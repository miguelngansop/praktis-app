import { alpha } from './color';

/**
 * Tokens du design system Nocturne (design/nocturne.css) + thème clair de la maquette
 * (design/Echo.dc.html, bloc `[data-theme="light"]`), recolorés avec l'identité Praktis
 * (logo : indigo profond, dégradé lavande → violet). Toute couleur, espace, rayon ou ombre
 * de l'app vient d'ici.
 */

/** Couleurs de marque, relevées sur le logo. */
export const brand = {
  /** Fond de l'icône. */
  indigo: '#2a1a66',
  /** Bas du dégradé du « P ». */
  violet: '#7c5cf0',
  /** Haut du dégradé du « P ». */
  lavender: '#d8ccff',
  /** Encre du mot-symbole. */
  ink: '#2d1b5e',
} as const;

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
  /** Fond translucide des cartes (laisse transparaître l'aurore). */
  glass: string;
  /** Liseré des cartes en verre. */
  glassBorder: string;
  /** Texte posé sur un dégradé primaire. */
  onPrimary: string;
  /** Erreurs de formulaire (corail lisible sur les deux fonds). */
  danger: string;
  /** Dégradés de marque (lavande → violet → indigo), du plus clair au plus sombre. */
  gradient: { primary: [string, string]; hero: [string, string, string]; glow: [string, string] };
  /** Halos de l'aurore : trois couleurs de blobs, du plus chaud au plus froid. */
  aurora: [string, string, string];
  shadow: { sm: Shadow; md: Shadow; lg: Shadow; glow: Shadow };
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
/** Rampe violette dérivée du dégradé du logo ; 900 = indigo de l'icône. */
const darkAccent: Ramp = {
  100: '#f4f0ff',
  200: '#e6ddff',
  300: '#d2c2ff',
  400: '#b59cff',
  500: '#9a7df8',
  600: '#7c5cf0',
  700: '#5f44c4',
  800: '#43308e',
  900: '#2a1a66',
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
  100: '#2a1a66',
  200: '#3d2a8a',
  300: '#5f44c4',
  400: '#6f52d8',
  500: '#9a7df8',
  600: '#b59cff',
  700: '#d2c2ff',
  800: '#e6ddff',
  900: '#f4f0ff',
};

const ACCENT = '#8b6cf6';

function build(name: ThemeName): Palette {
  const dark = name === 'dark';
  // Fonds teintés indigo (sombre) et lavande (clair), dans la continuité de l'icône.
  const bg = dark ? '#151030' : '#f3f0ff';
  const text = dark ? '#ece9fa' : '#1e1547';
  return {
    bg,
    surface: dark ? '#211a45' : '#ffffff',
    text,
    accent: ACCENT,
    divider: alpha(text, dark ? 0.16 : 0.12),
    neutral: dark ? darkNeutral : lightNeutral,
    accentRamp: dark ? darkAccent : lightAccent,
    primaryFill: alpha(ACCENT, 0.24),
    hairline: alpha(text, 0.09),
    track: alpha(text, 0.16),
    glass: dark ? alpha('#241c4d', 0.74) : alpha('#ffffff', 0.78),
    glassBorder: dark ? alpha(brand.lavender, 0.1) : alpha(brand.violet, 0.1),
    onPrimary: '#ffffff',
    danger: dark ? '#f39b93' : '#c2413a',
    gradient: {
      primary: ['#9a7df8', brand.violet],
      hero: [brand.violet, '#5f44c4', brand.indigo],
      glow: [alpha(brand.lavender, 0.35), alpha(brand.violet, 0)],
    },
    aurora: dark ? [brand.violet, '#b59cff', '#3d2a8a'] : ['#b59cff', brand.lavender, '#e6ddff'],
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
          glow: {
            shadowColor: brand.violet,
            shadowOpacity: 0.55,
            shadowRadius: 18,
            shadowOffset: { width: 0, height: 8 },
            elevation: 8,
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
          glow: {
            shadowColor: brand.violet,
            shadowOpacity: 0.35,
            shadowRadius: 16,
            shadowOffset: { width: 0, height: 8 },
            elevation: 8,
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

export const radius = { sm: 4, md: 8, lg: 14, card: 20, sheet: 32, pill: 999 } as const;

/** Ressorts partagés : un seul « toucher » sur toute l'app. */
export const motion = {
  /** Rebond à la pression (boutons, rangées, onglets). */
  press: { damping: 15, stiffness: 320, mass: 0.6 },
  /** Apparition / mise en place des éléments. */
  enter: { damping: 18, stiffness: 180, mass: 0.8 },
  /** Curseurs et interrupteurs. */
  snap: { damping: 20, stiffness: 300 },
} as const;

/**
 * Plus Jakarta Sans : géométrique et arrondie, dans l'esprit du mot-symbole Praktis.
 * Trois graisses chargées dans app/_layout.tsx ; les titres passent en semi-gras.
 */
export const font = {
  family: {
    regular: 'PlusJakartaSans',
    medium: 'PlusJakartaSans-Medium',
    semibold: 'PlusJakartaSans-SemiBold',
  },
  weight: { regular: '400', medium: '500', semibold: '600' },
} as const;

export type FontWeight = keyof typeof font.family;

/** Variantes de texte de la maquette (taille / interligne / lettrage). */
export const type = {
  title34: { fontSize: 34, lineHeight: 38, letterSpacing: -1.0, fontWeight: '600' },
  title28: { fontSize: 28, lineHeight: 32, letterSpacing: -0.5, fontWeight: '600' },
  title26: { fontSize: 26, lineHeight: 30, letterSpacing: -0.5, fontWeight: '600' },
  title22: { fontSize: 22, lineHeight: 27, letterSpacing: -0.4, fontWeight: '600' },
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
  /** Hauteur réservée sous le contenu pour la barre d'onglets flottante (capsule + marge). */
  tabBarHeight: 84,
  /** Capsule de la barre d'onglets. */
  tabCapsuleHeight: 64,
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
