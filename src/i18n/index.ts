import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';

import { fr } from './fr';

// eslint-disable-next-line import/no-named-as-default-member
void i18next.use(initReactI18next).init({
  lng: 'fr',
  fallbackLng: 'fr',
  resources: { fr: { translation: fr } },
  interpolation: { escapeValue: false },
  initAsync: false,
  pluralSeparator: '_',
});

/** `t('home.inProgress')` — traduction synchrone. */
// eslint-disable-next-line import/no-named-as-default-member
export const t = i18next.t.bind(i18next) as (key: string, opts?: Record<string, unknown>) => string;

export { fr };
export const FEELINGS = fr.practice.feelings;
export function feelingLabel(f: number | null | undefined): string {
  return f ? (FEELINGS[f - 1] ?? '—') : '—';
}

/** `tList('onboarding.promiseSituations')` — une liste de chaînes du dictionnaire. */
export function tList(key: string): string[] {
  const v = t(key, { returnObjects: true }) as unknown;
  return Array.isArray(v) ? (v as string[]) : [];
}
