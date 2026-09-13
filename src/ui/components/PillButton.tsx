import React from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { useTheme } from '../ThemeProvider';
import { radius } from '../tokens';
import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'ghost' | 'accentOutline';

interface Props {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  /** Hauteur : 50 (CTA principal), 48, 46, 40, 36 (chips), 30 (mini). */
  height?: 50 | 48 | 46 | 40 | 36 | 30;
  icon?: React.ReactNode;
  disabled?: boolean;
  /** Affiche le bouton à 45 % sans le désactiver (maquette : « opacity: 0.45 » sur les CTA non prêts). */
  dimmed?: boolean;
  selected?: boolean;
  block?: boolean;
  style?: ViewStyle;
  testID?: string;
  accessibilityLabel?: string;
}

/** Bouton pilule de la maquette : primaire = accent à 24 %, secondaire = contour, ghost = texte accent. */
export function PillButton({
  label,
  onPress,
  variant = 'primary',
  height = 50,
  icon,
  disabled,
  dimmed,
  selected,
  block = true,
  style,
  testID,
  accessibilityLabel,
}: Props) {
  const { palette } = useTheme();
  const fontVariant = height >= 46 ? 'body15' : height >= 36 ? 'caption13' : 'caption12';

  const colors = (() => {
    switch (variant) {
      case 'primary':
        return { bg: palette.primaryFill, fg: palette.accentRamp[100], border: 'transparent' };
      case 'accentOutline':
        return {
          bg: selected ? palette.accentRamp[900] : 'transparent',
          fg: palette.accentRamp[200],
          border: selected ? palette.accent : `${palette.accent}73`,
        };
      case 'ghost':
        return { bg: 'transparent', fg: palette.accentRamp[300], border: 'transparent' };
      default:
        return {
          bg: selected ? palette.accentRamp[900] : 'transparent',
          fg: selected ? palette.accentRamp[200] : palette.neutral[300],
          border: selected ? palette.accent : palette.hairline,
        };
    }
  })();

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled, selected: !!selected }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        {
          height,
          paddingHorizontal: height >= 46 ? 18 : height >= 36 ? 14 : 11,
          backgroundColor: pressed && variant === 'primary' ? palette.accentRamp[900] : colors.bg,
          borderColor: colors.border,
          opacity: disabled || dimmed ? 0.45 : 1,
          alignSelf: block ? 'stretch' : 'flex-start',
        },
        style,
      ]}
    >
      {icon ? <View style={styles.icon}>{icon}</View> : null}
      <Text
        variant={fontVariant}
        color={colors.fg}
        weight={variant === 'primary' ? 'medium' : 'regular'}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  icon: { alignItems: 'center', justifyContent: 'center' },
});
