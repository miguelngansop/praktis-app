import React from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { useTheme } from '../ThemeProvider';
import { radius } from '../tokens';

interface Props {
  icon: React.ReactNode;
  onPress?: () => void;
  size?: number;
  /** outline = contour discret · accent = contour accent · filled = accent plein (FAB). */
  variant?: 'outline' | 'accent' | 'filled' | 'subtle';
  /** Point de notification. */
  badge?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  accessibilityLabel: string;
  testID?: string;
}

/** Bouton rond ≥ 44 pt. */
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
    outline: { bg: 'transparent', border: palette.hairline },
    accent: { bg: 'transparent', border: palette.accent },
    filled: { bg: palette.accent, border: 'transparent' },
    subtle: { bg: `${palette.text}14`, border: 'transparent' },
  }[variant];

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      onPress={onPress}
      hitSlop={size < 44 ? (44 - size) / 2 : 0}
      style={({ pressed }) => [
        styles.base,
        {
          width: size,
          height: size,
          backgroundColor: pressed && variant === 'accent' ? palette.accentRamp[900] : look.bg,
          borderColor: look.border,
          opacity: disabled ? 0.45 : 1,
        },
        variant === 'filled' ? palette.shadow.lg : null,
        style,
      ]}
    >
      {icon}
      {badge ? <View style={[styles.badge, { backgroundColor: palette.accent }]} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: { position: 'absolute', top: 9, right: 10, width: 6, height: 6, borderRadius: 3 },
});
