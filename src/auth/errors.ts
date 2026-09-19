import { isClerkAPIResponseError } from '@clerk/expo';

import { t } from '@/i18n';

/** Code Clerk → clé i18n `auth.errors.*` ; le reste passe par le message long de Clerk. */
const KNOWN: Record<string, string> = {
  form_param_format_invalid: 'invalidEmail',
  form_identifier_not_found: 'notFound',
  form_code_incorrect: 'wrongCode',
  verification_expired: 'expiredCode',
  verification_failed: 'wrongCode',
  too_many_requests: 'tooMany',
  session_exists: 'sessionExists',
  form_identifier_exists: 'exists',
};

export function clerkErrorMessage(error: unknown): string {
  if (isClerkAPIResponseError(error)) {
    const first = error.errors[0];
    const key = first?.code ? KNOWN[first.code] : undefined;
    if (key) return t(`auth.errors.${key}`);
    return first?.longMessage || first?.message || t('auth.errors.generic');
  }
  if (error instanceof Error && /network|fetch/i.test(error.message))
    return t('auth.errors.network');
  return t('auth.errors.generic');
}

export function clerkErrorCode(error: unknown): string | undefined {
  return isClerkAPIResponseError(error) ? error.errors[0]?.code : undefined;
}
