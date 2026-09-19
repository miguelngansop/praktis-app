/**
 * Variables publiques des comptes et des achats. Expo les remplace à la compilation
 * (`process.env.EXPO_PUBLIC_*` doit rester littéral), d'où cette table lue une fois ;
 * les tests la surchargent avec `__setEnv`.
 */
const VALUES = {
  EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY,
  EXPO_PUBLIC_CLERK_SSO: process.env.EXPO_PUBLIC_CLERK_SSO,
  EXPO_PUBLIC_REVENUECAT_IOS_KEY: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
  EXPO_PUBLIC_REVENUECAT_ANDROID_KEY: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
};

export type PublicEnv = keyof typeof VALUES;

const overrides: Partial<Record<PublicEnv, string | undefined>> = {};

/** Valeur nettoyée (`undefined` si vide). */
export function env(name: PublicEnv): string | undefined {
  const v = name in overrides ? overrides[name] : VALUES[name];
  const trimmed = v?.trim();
  return trimmed || undefined;
}

/** Pour les tests. */
export function __setEnv(patch: Partial<Record<PublicEnv, string | undefined>> | null): void {
  for (const k of Object.keys(overrides) as PublicEnv[]) delete overrides[k];
  if (patch) Object.assign(overrides, patch);
}
