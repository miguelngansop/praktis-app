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

export const log = {
  warn(message: string, context?: Record<string, unknown>): void {
    console.warn(message, context ?? '');
    reporter?.captureMessage(message, context);
  },
  error(error: unknown, context?: Record<string, unknown>): void {
    console.error(error, context ?? '');
    reporter?.captureException(error, context);
  },
};
