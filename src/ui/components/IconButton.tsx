import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';

import { useTheme } from '../ThemeProvider';
import { radius } from '../tokens';
import { Tappable } from './Tappable';

interface Props {
  icon: React.ReactNode;
  onPress?: () => void;
  size?: number;
  /** outline = contour discret · accent = contour accent · filled = dégradé (FAB) · subtle = fond léger. */
  variant?: 'outline' | 'accent' | 'filled' | 'subtle';
  /** Point de notification. */
  badge?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  accessibilityLabel: string;
  testID?: string;
}

/** Bouton rond ≥ 44 pt, qui rebondit sous le doigt. */
export function IconButton({
  icon,
  onPress,
  size = 44,
  variant = 'outline',
  badge,
  disabled,
  style,
  accessibilityLabel,
  testID,
}: Props) {
  const { palette } = useTheme();
  const look = {
    outline: { bg: palette.glass, border: palette.glassBorder },
    accent: { bg: `${palette.accent}1f`, border: `${palette.accent}8c` },
    filled: { bg: 'transparent', border: 'transparent' },
    subtle: { bg: `${palette.text}14`, border: 'transparent' },
  }[variant];

  return (
    <Tappable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      pressScale={0.9}
      hitSlop={size < 44 ? (44 - size) / 2 : 0}
      style={[
        styles.base,
        {
          width: size,
          height: size,
          backgroundColor: look.bg,
          borderColor: look.border,
          opacity: disabled ? 0.45 : 1,
        },
        variant === 'filled' ? palette.shadow.glow : null,
        style,
      ]}
    >
      {variant === 'filled' ? (
        <LinearGradient
          pointerEvents="none"
          colors={palette.gradient.primary}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: radius.pill }]}
        />
      ) : null}
      {icon}
      {badge ? (
        <View style={[styles.badgeHalo, { backgroundColor: `${palette.accent}55` }]}>
          <View style={[styles.badge, { backgroundColor: palette.accent }]} />
        </View>
      ) : null}
    </Tappable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  badgeHalo: {
    position: 'absolute',
    top: 6,
    right: 7,
    width: 12,
    height: 12,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: { width: 6, height: 6, borderRadius: 3 },
});
