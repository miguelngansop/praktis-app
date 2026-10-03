/**
 * Journalisation applicative. Par défaut : `console.warn/error` uniquement.
 * Un rapporteur (Sentry…) se branche via `setErrorReporter` au démarrage ;
 * `EXPO_PUBLIC_SENTRY_DSN` indique s'il faut le faire (voir README).
 */
export interface ErrorReporter {
  captureException(error: unknown, context?: Record<string, unknown>): void;
  captureMessage(message: string, context?: Record<string, unknown>): void;
}

let reporter: ErrorReporter | null = null;

export function setErrorReporter(r: ErrorReporter | null): void {
  reporter = r;
}

export function isReportingEnabled(): boolean {
  return !!process.env.EXPO_PUBLIC_SENTRY_DSN?.trim();
}

/**
 * Rapporteur de plantages de l'app, ou `null` s'il n'y en a pas : le démarrage (app/_layout)
 * ne le branche que s'il existe. Aujourd'hui aucun SDK n'est installé, donc toujours `null`.
 *
 * TODO(Sentry) : installer `@sentry/react-native` (plugin Expo + upload des sourcemaps via EAS),
 * puis, ici, quand `isReportingEnabled()` :
 *   Sentry.init({ dsn: process.env.EXPO_PUBLIC_SENTRY_DSN, environment: … });
 *   return {
 *     captureException: (e, context) => Sentry.captureException(e, { extra: context }),
 *     captureMessage: (m, context) => Sentry.captureMessage(m, { extra: context }),
 *   };
 * et envelopper le composant racine avec `Sentry.wrap` (app/_layout.tsx).
 */
export function createCrashReporter(): ErrorReporter | null {
  if (!isReportingEnabled()) return null;
  return null;
}

export const log = {
  warn(message: string, context?: Record<string, unknown>): void {
    console.warn(message, context ?? '');
    reporter?.captureMessage(message, context);
  },
  /**
   * Erreur attendue et déjà gérée par l'UI (IA indisponible, quota, réseau…) : avertissement
   * sans LogBox rouge en dev, message (pas d'exception) côté rapporteur.
   */
  handled(error: unknown, context?: Record<string, unknown>): void {
    const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    console.warn(message, context ?? '');
    reporter?.captureMessage(message, context);
  },
  error(error: unknown, context?: Record<string, unknown>): void {
    console.error(error, context ?? '');
    reporter?.captureException(error, context);
  },
};
