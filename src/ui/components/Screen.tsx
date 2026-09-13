import { BlurView } from 'expo-blur';
import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../ThemeProvider';
import { layout } from '../tokens';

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
  style?: ViewStyle;
  contentStyle?: ViewStyle;
  testID?: string;
}

/** Décalage de défilement à partir duquel le header se floute (contenu dessous). */
const BLUR_AFTER = 6;

/**
 * Écran de base : fond du thème, safe area, header collant flouté comme dans la maquette,
 * gouttière de 20 pt. Le flou n'apparaît qu'une fois du contenu passé sous le header, pour
 * que celui-ci se fonde dans le fond au repos.
 */
export function Screen({
  children,
  header,
  scroll = true,
  withTabBar = false,
  gap = 22,
  overlay,
  footer,
  style,
  contentStyle,
  testID,
}: Props) {
  const { palette, name } = useTheme();
  const insets = useSafeAreaInsets();
  const [scrolled, setScrolled] = useState(false);
  const [footerHeight, setFooterHeight] = useState(0);
  const bottomPad =
    contentBottomPadding({ withTabBar, overlay: !!overlay, footerHeight }) + insets.bottom;

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = e.nativeEvent.contentOffset.y > BLUR_AFTER;
    if (next !== scrolled) setScrolled(next);
  };

  const headerNode = header ? (
    <BlurView
      intensity={scrolled ? 40 : 0}
      tint={name}
      style={[
        styles.header,
        {
          paddingTop: Math.max(insets.top, 20) + 6,
          backgroundColor: scrolled ? `${palette.bg}dd` : palette.bg,
        },
      ]}
    >
      {header}
    </BlurView>
  ) : null;

  const body = scroll ? (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[
        { paddingHorizontal: layout.screenPadding, paddingBottom: bottomPad, gap },
        contentStyle,
      ]}
      stickyHeaderIndices={header ? [0] : undefined}
      onScroll={onScroll}
      scrollEventThrottle={32}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      {headerNode ? <View style={styles.stickyWrap}>{headerNode}</View> : null}
      {children}
    </ScrollView>
  ) : (
    <View
      style={[styles.flex, { paddingHorizontal: layout.screenPadding, paddingBottom: bottomPad }]}
    >
      {headerNode ? <View style={styles.stickyWrap}>{headerNode}</View> : null}
      {children}
    </View>
  );

  const footerNode = footer ? (
    <BlurView
      intensity={40}
      tint={name}
      onLayout={(e) => setFooterHeight(e.nativeEvent.layout.height)}
      style={[
        styles.footer,
        {
          paddingBottom: Math.max(insets.bottom, 12) + 8,
          borderTopColor: palette.divider,
          backgroundColor: `${palette.bg}dd`,
        },
      ]}
    >
      {footer}
    </BlurView>
  ) : null;

  return (
    <View testID={testID} style={[styles.flex, { backgroundColor: palette.bg }, style]}>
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
    paddingTop: 12,
    gap: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
