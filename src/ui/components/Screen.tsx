import { BlurView } from 'expo-blur';
import React from 'react';
import { ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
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
  style?: ViewStyle;
  contentStyle?: ViewStyle;
  testID?: string;
}

/**
 * Écran de base : fond du thème, safe area, header collant flouté comme dans la maquette,
 * gouttière de 20 pt.
 */
export function Screen({
  children,
  header,
  scroll = true,
  withTabBar = false,
  gap = 22,
  style,
  contentStyle,
  testID,
}: Props) {
  const { palette, name } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomPad = (withTabBar ? layout.tabBarHeight + 40 : 26) + insets.bottom;

  const headerNode = header ? (
    <BlurView
      intensity={40}
      tint={name}
      style={[
        styles.header,
        { paddingTop: Math.max(insets.top, 20) + 14, backgroundColor: `${palette.bg}dd` },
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

  return (
    <View testID={testID} style={[styles.flex, { backgroundColor: palette.bg }, style]}>
      {body}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stickyWrap: { marginHorizontal: -layout.screenPadding, zIndex: 5 },
  header: { paddingHorizontal: layout.screenPadding, paddingBottom: 12, gap: 12 },
});
