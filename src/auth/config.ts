import { env } from '@/lib/env';

/** Clé publique Clerk ; absente → l'app tourne sans compte (mode démo / tests). */
export function clerkPublishableKey(): string | null {
  return env('EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY') ?? null;
}

export function isAuthConfigured(): boolean {
  return !!clerkPublishableKey();
}

/** Fournisseurs sociaux affichés sur l'écran de connexion (`EXPO_PUBLIC_CLERK_SSO=apple,google`). */
export type SsoProvider = 'apple' | 'google';

export function ssoProviders(): SsoProvider[] {
  const raw = env('EXPO_PUBLIC_CLERK_SSO') ?? '';
  return raw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter((s): s is SsoProvider => s === 'apple' || s === 'google');
}
