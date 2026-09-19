import React, { useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../ThemeProvider';
import { layout } from '../tokens';
import { Aurora } from './Aurora';
import { FadingBlur } from './FadingBlur';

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
  testID,
}: Props) {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const progress = useSharedValue(0);
  const [footerHeight, setFooterHeight] = useState(0);
  // Colonne fixe (écrans d'enregistrement) : juste la safe area, chaque point compte.
  const bottomPad = scroll
    ? contentBottomPadding({ withTabBar, overlay: !!overlay, footerHeight }) + insets.bottom
    : Math.max(insets.bottom, 12);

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

/** Marge sous le contenu : barre d'onglets, FAB (58 pt + 16 pt d'écart) ou pied collant. */
function contentBottomPadding({
  withTabBar,
  overlay,
  footerHeight,
}: {
  withTabBar: boolean;
  overlay: boolean;
  footerHeight: number;
}): number {
  const FAB_CLEARANCE = 96;
  const TAB_CLEARANCE = 40;
  const FOOTER_GAP = 12;
  const PLAIN = 26;
  if (withTabBar) return layout.tabBarHeight + (overlay ? FAB_CLEARANCE : TAB_CLEARANCE);
  if (footerHeight) return footerHeight + FOOTER_GAP;
  return PLAIN;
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
