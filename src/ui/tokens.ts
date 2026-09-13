/**
 * Tokens du design system Nocturne (design/nocturne.css) + thème clair de la maquette
 * (design/Echo.dc.html, bloc `[data-theme="light"]`). Toute couleur, espace, rayon ou ombre
 * de l'app vient d'ici.
 */
import { alpha } from './color';

export type ThemeName = 'dark' | 'light';
export type ThemePreference = ThemeName | 'system';

export type Ramp = {
  100: string;
  200: string;
  300: string;
  400: string;
  500: string;
  600: string;
  700: string;
  800: string;
  900: string;
};

export interface Palette {
  bg: string;
  surface: string;
  text: string;
  accent: string;
  divider: string;
  neutral: Ramp;
  accentRamp: Ramp;
  /** Fond des actions primaires (accent à 24 %). */
  primaryFill: string;
  /** Contour discret (texte à 9 %). */
  hairline: string;
  /** Piste des toggles inactifs (texte à 16 %). */
  track: string;
  shadow: { sm: Shadow; md: Shadow; lg: Shadow };
}

export interface Shadow {
  shadowColor: string;
  shadowOpacity: number;
  shadowRadius: number;
  shadowOffset: { width: number; height: number };
  elevation: number;
}

const darkNeutral: Ramp = {
  100: '#f3f5fe',
  200: '#e4e7f5',
  300: '#cfd3e5',
  400: '#b2b6ca',
  500: '#9397ab',
  600: '#75798c',
  700: '#595d6c',
  800: '#3f424d',
  900: '#292b31',
};
const darkAccent: Ramp = {
  100: '#f5f4ff',
  200: '#e7e5fe',
  300: '#d2cefd',
  400: '#b5abfc',
  500: '#968ae0',
  600: '#796cbf',
  700: '#5d5294',
  800: '#423a6a',
  900: '#2b2741',
};
const lightNeutral: Ramp = {
  100: '#292b31',
  200: '#3f424d',
  300: '#4a4d5a',
  400: '#595d6c',
  500: '#6b6f82',
  600: '#8a8ea1',
  700: '#b2b6ca',
  800: '#d5d8e6',
  900: '#e4e7f5',
};
const lightAccent: Ramp = {
  100: '#2b2741',
  200: '#3e3566',
  300: '#5d5294',
  400: '#6f63b3',
  500: '#968ae0',
  600: '#b5abfc',
  700: '#d2cefd',
  800: '#e7e5fe',
  900: '#f5f4ff',
};

const ACCENT = '#9184d9';

function build(name: ThemeName): Palette {
  const dark = name === 'dark';
  const bg = dark ? '#161826' : '#eef0f8';
  const text = dark ? '#e9e9ed' : '#161826';
  return {
    bg,
    surface: dark ? '#232532' : '#fafbff',
    text,
    accent: ACCENT,
    divider: alpha(text, dark ? 0.16 : 0.12),
    neutral: dark ? darkNeutral : lightNeutral,
    accentRamp: dark ? darkAccent : lightAccent,
    primaryFill: alpha(ACCENT, 0.24),
    hairline: alpha(text, 0.09),
    track: alpha(text, 0.16),
    shadow: dark
      ? {
          sm: {
            shadowColor: '#000',
            shadowOpacity: 0.35,
            shadowRadius: 2,
            shadowOffset: { width: 0, height: 1 },
            elevation: 1,
          },
          md: {
            shadowColor: '#000',
            shadowOpacity: 0.55,
            shadowRadius: 18,
            shadowOffset: { width: 0, height: 6 },
            elevation: 6,
          },
          lg: {
            shadowColor: '#000',
            shadowOpacity: 0.65,
            shadowRadius: 40,
            shadowOffset: { width: 0, height: 16 },
            elevation: 12,
          },
        }
      : {
          sm: {
            shadowColor: '#161826',
            shadowOpacity: 0.08,
            shadowRadius: 2,
            shadowOffset: { width: 0, height: 1 },
            elevation: 1,
          },
          md: {
            shadowColor: '#161826',
            shadowOpacity: 0.1,
            shadowRadius: 18,
            shadowOffset: { width: 0, height: 6 },
            elevation: 6,
          },
          lg: {
            shadowColor: '#161826',
            shadowOpacity: 0.14,
            shadowRadius: 36,
            shadowOffset: { width: 0, height: 14 },
            elevation: 12,
          },
        },
  };
}

export const palettes: Record<ThemeName, Palette> = { dark: build('dark'), light: build('light') };

/** Échelle compacte (densité 0,7×) de Nocturne, arrondie au demi-point, plus les pas de la maquette. */
export const space = {
  1: 3,
  2: 6,
  3: 8,
  4: 11,
  5: 14,
  6: 17,
  7: 20,
  8: 22,
  9: 26,
  10: 34,
} as const;

export const radius = { sm: 4, md: 8, lg: 14, card: 16, sheet: 28, pill: 999 } as const;

export const font = {
  /** Familles chargées dans app/_layout.tsx (Inter 400 et 500). */
  family: { regular: 'Inter', medium: 'Inter-Medium' },
  weight: { regular: '400', medium: '500' },
} as const;

/** Variantes de texte de la maquette (taille / interligne / lettrage). */
export const type = {
  title34: { fontSize: 34, lineHeight: 36, letterSpacing: -1.2, fontWeight: '500' },
  title28: { fontSize: 28, lineHeight: 31, letterSpacing: -0.56, fontWeight: '500' },
  title26: { fontSize: 26, lineHeight: 30, letterSpacing: -0.65, fontWeight: '500' },
  title22: { fontSize: 22, lineHeight: 26, letterSpacing: -0.44, fontWeight: '500' },
  body18: { fontSize: 18, lineHeight: 29, letterSpacing: -0.18, fontWeight: '400' },
  body17: { fontSize: 17, lineHeight: 22, letterSpacing: 0, fontWeight: '400' },
  body15: { fontSize: 15, lineHeight: 21, letterSpacing: 0, fontWeight: '400' },
  body14: { fontSize: 14, lineHeight: 20, letterSpacing: 0, fontWeight: '400' },
  caption13: { fontSize: 13, lineHeight: 18, letterSpacing: 0, fontWeight: '400' },
  caption12: { fontSize: 12, lineHeight: 16, letterSpacing: 0, fontWeight: '400' },
  caption11: { fontSize: 11, lineHeight: 14, letterSpacing: 0, fontWeight: '400' },
  label13: {
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.13,
    fontWeight: '400',
    textTransform: 'uppercase',
  },
} as const;

export const layout = {
  screenPadding: 20,
  tabBarHeight: 84,
  headerTop: 56,
  headerTopNested: 50,
  touchTarget: 44,
} as const;

/** Couleur d'une barre de ressenti (1–5), comme `barColor` dans la maquette. */
export function feelingColor(p: Palette, v: number): string {
  if (v >= 4) return p.accent;
  if (v >= 3) return p.accentRamp[600];
  if (v >= 1) return p.accentRamp[800];
  return p.neutral[800];
}
