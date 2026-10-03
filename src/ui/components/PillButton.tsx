import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet, View, type Insets, type ViewStyle } from 'react-native';

import { useTheme } from '../ThemeProvider';
import { radius } from '../tokens';
import { Tappable } from './Tappable';
import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'ghost' | 'accentOutline';

interface Props {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  /** Hauteur : 50 (CTA principal), 48, 46, 40, 36 (chips), 30 (mini). */
  height?: 50 | 48 | 46 | 40 | 36 | 30;
  /** Icône (Phosphor, ActivityIndicator…) : sa couleur est imposée, celle du libellé. */
  icon?: React.ReactNode;
  disabled?: boolean;
  /** Affiche le bouton à 45 % sans le désactiver (CTA non prêts). */
  dimmed?: boolean;
  selected?: boolean;
  block?: boolean;
  style?: ViewStyle;
  testID?: string;
  accessibilityLabel?: string;
  /** Agrandit la zone touchable d'une pilule basse (36 pt) jusqu'aux 44 pt recommandés. */
  hitSlop?: number | Insets;
}

/**
 * Bouton pilule : primaire = dégradé lavande → violet avec halo, secondaire = contour,
 * ghost = texte accent. Rebondit sous le doigt.
 */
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
  hitSlop,
}: Props) {
  const { palette } = useTheme();
  const fontVariant = height >= 46 ? 'body15' : height >= 36 ? 'caption13' : 'caption12';
  const primary = variant === 'primary';
  const big = height >= 46;

  const colors = (() => {
    switch (variant) {
      case 'primary':
        return { bg: 'transparent', fg: palette.onPrimary, border: 'transparent' };
      case 'accentOutline':
        return {
          bg: selected ? palette.accentRamp[900] : `${palette.accent}14`,
          fg: palette.accentRamp[200],
          border: selected ? palette.accent : `${palette.accent}66`,
        };
      case 'ghost':
        return { bg: 'transparent', fg: palette.accentRamp[300], border: 'transparent' };
      default:
        return {
          bg: selected ? palette.accentRamp[900] : palette.glass,
          fg: selected ? palette.accentRamp[200] : palette.neutral[300],
          border: selected ? palette.accent : palette.glassBorder,
        };
    }
  })();

  return (
    <Tappable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled, selected: !!selected }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={hitSlop ?? (height < 44 ? (44 - height) / 2 : undefined)}
      pressScale={big ? 0.97 : 0.94}
      style={[
        styles.base,
        {
          // Hauteur minimale, pas fixe : en très grande taille de texte, la pilule grandit au lieu
          // de rogner son libellé.
          minHeight: height,
          paddingVertical: 4,
          paddingHorizontal: big ? 20 : height >= 36 ? 14 : 11,
          backgroundColor: colors.bg,
          borderColor: colors.border,
          opacity: disabled || dimmed ? 0.45 : 1,
          alignSelf: block ? 'stretch' : 'flex-start',
        },
        primary && big && !disabled && !dimmed ? palette.shadow.glow : null,
        style,
      ]}
    >
      {primary ? (
        <LinearGradient
          pointerEvents="none"
          colors={palette.gradient.primary}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: radius.pill }]}
        />
      ) : null}
      {icon ? (
        <View style={styles.icon}>
          {React.isValidElement<{ color?: string }>(icon)
            ? React.cloneElement(icon, { color: colors.fg })
            : icon}
        </View>
      ) : null}
      <Text
        variant={fontVariant}
        color={colors.fg}
        weight={primary ? 'semibold' : 'medium'}
        align="center"
        style={styles.label}
        maxFontSizeMultiplier={1.6}
      >
        {label}
      </Text>
    </Tappable>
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
  label: { flexShrink: 1 },
});
