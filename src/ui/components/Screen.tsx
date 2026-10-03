import React, { useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../ThemeProvider';
import { layout } from '../tokens';
import { useScreenActive } from '../useScreenActive';
import { Aurora } from './Aurora';
import { FadingBlur } from './FadingBlur';
import { tabBarTop } from './tabBarMetrics';
import { useToastClearance } from './Toast';

interface Props {
  children: React.ReactNode;
  /** Contenu du header collant (titre, bouton retour…). */
  header?: React.ReactNode;
  /** `true` : le contenu défile. `false` : colonne flex fixe (écrans d'enregistrement). */
  scroll?: boolean;
  /** Réserve la hauteur de la barre d'onglets en bas. */
  withTabBar?: boolean;
  /** Espacement vertical entre enfants (mode scroll). */
  gap?: number;
  /** Éléments flottants (FAB…) posés par-dessus le contenu, hors du défilement. */
  overlay?: React.ReactNode;
  /** Pied collant (action principale) : toujours visible, le contenu défile dessous. */
  footer?: React.ReactNode;
  /** Énergie 0–1 transmise à l'aurore (niveau micro pendant une prise). */
  energy?: number;
  /** Intensité de l'aurore (1 par défaut ; 0 pour la couper). */
  aurora?: number;
  style?: ViewStyle;
  contentStyle?: ViewStyle;
  /** Accès au défilement (ex. amener un panneau déplié au-dessus du pied collant). */
  scrollRef?: React.Ref<Animated.ScrollView>;
  testID?: string;
}

/** Défilement sur lequel le voile du header monte de 0 à 1 (continu, jamais un « clic »). */
const BLUR_OVER = 48;

/**
 * Écran de base : fond du thème avec l'aurore qui dérive derrière, safe area, header collant,
 * gouttière de 20 pt. Le header n'a ni fond ni trait : quand du contenu passe dessous, un flou
 * monte avec le défilement et s'évanouit vers le bas, sans bord visible.
 */
export function Screen({
  children,
  header,
  scroll = true,
  withTabBar = false,
  gap = 22,
  overlay,
  footer,
  energy,
  aurora = 1,
  style,
  contentStyle,
  scrollRef,
  testID,
}: Props) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const progress = useSharedValue(0);
  const [footerHeight, setFooterHeight] = useState(0);
  const active = useScreenActive();
  // Haut de la barre d'onglets flottante, mesuré depuis le bas de l'écran (safe area comprise).
  const tabTop = withTabBar ? tabBarTop(insets.bottom) : 0;
  // Colonne fixe (écrans d'enregistrement) : juste la safe area, chaque point compte.
  const bottomPad = scroll
    ? contentBottomPadding({ tabTop, overlay: !!overlay, footerHeight, safeBottom: insets.bottom })
    : Math.max(insets.bottom, 12);
  // Les toasts de cet écran s'affichent au-dessus de son pied collant ou de la barre d'onglets.
  useToastClearance(footer ? footerHeight : tabTop, active);

  const onScroll = useAnimatedScrollHandler((e) => {
    progress.value = Math.min(1, Math.max(0, e.contentOffset.y / BLUR_OVER));
  });

  const headerNode = header ? (
    <FadingBlur
      progress={progress}
      style={[styles.header, { paddingTop: Math.max(insets.top, 20) + 6 }]}
    >
      {header}
    </FadingBlur>
  ) : null;

  const body = scroll ? (
    <Animated.ScrollView
      ref={scrollRef}
      style={styles.flex}
      contentContainerStyle={[
        { paddingHorizontal: layout.screenPadding, paddingBottom: bottomPad, gap },
        contentStyle,
      ]}
      stickyHeaderIndices={header ? [0] : undefined}
      onScroll={onScroll}
      scrollEventThrottle={16}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {headerNode ? <View style={styles.stickyWrap}>{headerNode}</View> : null}
      {children}
    </Animated.ScrollView>
  ) : (
    <View
      style={[styles.flex, { paddingHorizontal: layout.screenPadding, paddingBottom: bottomPad }]}
    >
      {headerNode ? <View style={styles.stickyWrap}>{headerNode}</View> : null}
      {children}
    </View>
  );

  const footerNode = footer ? (
    <FadingBlur
      edge="top"
      onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}
      style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) + 8 }]}
    >
      {footer}
    </FadingBlur>
  ) : null;

  return (
    <View testID={testID} style={[styles.flex, { backgroundColor: palette.bg }, style]}>
      {aurora > 0 ? <Aurora energy={energy} intensity={aurora} /> : null}
      {body}
      {overlay}
      {footerNode}
    </View>
  );
}

/**
 * Marge sous le contenu défilant, pour que le dernier élément s'arrête au-dessus de ce qui flotte
 * en bas une fois tout en bas : la barre d'onglets (sa hauteur réelle, safe area comprise), le FAB
 * (58 pt + 16 pt d'écart) ou le pied collant.
 */
function contentBottomPadding({
  tabTop,
  overlay,
  footerHeight,
  safeBottom,
}: {
  tabTop: number;
  overlay: boolean;
  footerHeight: number;
  safeBottom: number;
}): number {
  const FAB_CLEARANCE = 96;
  const TAB_GAP = 40;
  const FOOTER_GAP = 12;
  const PLAIN = 26;
  if (tabTop) return tabTop + (overlay ? FAB_CLEARANCE : TAB_GAP);
  if (footerHeight) return footerHeight + FOOTER_GAP + safeBottom;
  return PLAIN + safeBottom;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stickyWrap: { marginHorizontal: -layout.screenPadding, zIndex: 5 },
  header: { paddingHorizontal: layout.screenPadding, paddingBottom: 12, gap: 12 },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: layout.screenPadding,
    gap: 6,
  },
});
