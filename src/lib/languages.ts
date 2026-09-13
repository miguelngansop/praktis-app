/** Langues cibles et accents (libellés de la maquette → locales BCP-47). */
export interface Accent {
  label: string;
  locale: string;
}
export interface Language {
  code: string;
  label: string;
  accents: Accent[];
}

export const LANGUAGES: Language[] = [
  {
    code: 'en',
    label: 'Anglais',
    accents: [
      { label: 'Américain', locale: 'en-US' },
      { label: 'Canadien', locale: 'en-CA' },
      { label: 'Britannique', locale: 'en-GB' },
    ],
  },
  {
    code: 'fr',
    label: 'Français',
    accents: [
      { label: 'France', locale: 'fr-FR' },
      { label: 'Québec', locale: 'fr-CA' },
      { label: 'Belgique', locale: 'fr-BE' },
    ],
  },
  {
    code: 'es',
    label: 'Espagnol',
    accents: [
      { label: 'Espagne', locale: 'es-ES' },
      { label: 'Mexique', locale: 'es-MX' },
      { label: 'Argentine', locale: 'es-AR' },
    ],
  },
  {
    code: 'de',
    label: 'Allemand',
    accents: [
      { label: 'Allemagne', locale: 'de-DE' },
      { label: 'Autriche', locale: 'de-AT' },
      { label: 'Suisse', locale: 'de-CH' },
    ],
  },
  { code: 'it', label: 'Italien', accents: [{ label: 'Standard', locale: 'it-IT' }] },
  {
    code: 'pt',
    label: 'Portugais',
    accents: [
      { label: 'Portugal', locale: 'pt-PT' },
      { label: 'Brésil', locale: 'pt-BR' },
    ],
  },
  { code: 'ja', label: 'Japonais', accents: [{ label: 'Standard', locale: 'ja-JP' }] },
  { code: 'zh', label: 'Mandarin', accents: [{ label: 'Standard', locale: 'zh-CN' }] },
];

export function languageByCode(code: string): Language {
  return LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0]!;
}

export function accentLabel(code: string, locale: string): string {
  return languageByCode(code).accents.find((a) => a.locale === locale)?.label ?? locale;
}

/** Premier accent d'une langue (défaut lors d'un changement de langue). */
export function defaultAccent(code: string): string {
  return languageByCode(code).accents[0]!.locale;
}

/** « Pitch · EN » */
export function kickerFor(kindLabel: string, code: string): string {
  return `${kindLabel} · ${code.slice(0, 2).toUpperCase()}`;
}
