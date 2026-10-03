import React from 'react';
import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import { useTheme } from '../ThemeProvider';
import { type FontWeight, type Palette, type Ramp, type, font } from '../tokens';

export type TextVariant = keyof typeof type;

/** Graisse CSS de la variante → famille chargée. */
const WEIGHT_BY_CSS: Record<string, FontWeight> = {
  '400': 'regular',
  '500': 'medium',
  '600': 'semibold',
};

/**
 * Plafond Dynamic Type par variante. Le corps de texte (body*) suit la taille système sans limite :
 * c'est lui qu'on lit. Les grands titres sont déjà grands, et les petites légendes vivent souvent
 * dans des pastilles ou des rangées de hauteur fixe qu'elles feraient déborder. Chaque appel peut
 * resserrer ou relâcher ce plafond avec `maxFontSizeMultiplier`.
 */
const MAX_SCALE: Partial<Record<TextVariant, number>> = {
  title34: 1.4,
  title28: 1.5,
  title26: 1.5,
  title22: 1.6,
  caption12: 1.6,
  caption11: 1.5,
  label13: 1.6,
};

/** Clé de couleur : rôle direct, ou pas de rampe `neutral500` / `accent300`. */
export type ColorKey =
  'text' | 'accent' | 'bg' | 'danger' | `neutral${keyof Ramp}` | `accent${keyof Ramp}`;

export function resolveColor(p: Palette, key: ColorKey | string): string {
  if (key === 'text' || key === 'accent' || key === 'bg' || key === 'danger') return p[key];
  const m = /^(neutral|accent)(\d{3})$/.exec(key);
  if (m) {
    const step = Number(m[2]) as keyof Ramp;
    return m[1] === 'neutral' ? p.neutral[step] : p.accentRamp[step];
  }
  return key;
}

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  color?: ColorKey | string;
  /** Chiffres à largeur fixe (chronos, heures). */
  tabular?: boolean;
  align?: TextStyle['textAlign'];
  weight?: FontWeight;
}

export function Text({
  variant = 'body15',
  color = 'text',
  tabular,
  align,
  weight,
  style,
  maxFontSizeMultiplier,
  ...rest
}: TextProps) {
  const { palette } = useTheme();
  const base = type[variant];
  const w: FontWeight = weight ?? WEIGHT_BY_CSS[base.fontWeight] ?? 'regular';
  return (
    <RNText
      {...rest}
      maxFontSizeMultiplier={maxFontSizeMultiplier ?? MAX_SCALE[variant]}
      style={[
        base as TextStyle,
        {
          color: resolveColor(palette, color),
          fontFamily: font.family[w],
          fontWeight: font.weight[w],
        },
        tabular ? { fontVariant: ['tabular-nums'] } : null,
        align ? { textAlign: align } : null,
        style,
      ]}
    />
  );
}
