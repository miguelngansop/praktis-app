import { useSignIn, useSignUp } from '@clerk/expo';
import { useEffect, useState } from 'react';

import { clerkErrorCode, clerkErrorMessage } from '@/auth';
import { t } from '@/i18n';
import { log } from '@/lib/log';

export type EmailStep = 'email' | 'code';

/** Délai imposé par Clerk entre deux envois de code. */
export const RESEND_COOLDOWN_S = 30;

/** Temps laissé à la coche de succès avant que la session ne s'active. */
const SUCCESS_BEAT_MS = 650;

/**
 * Connexion sans mot de passe : un code reçu par e-mail, que le compte existe ou non
 * (`signUpIfMissing`). Si le compte n'existe pas, la vérification est transférée vers une
 * inscription, finalisée sans autre champ (l'instance Clerk ne demande que l'e-mail).
 */
export function useEmailSignIn() {
  const { signIn, fetchStatus } = useSignIn();
  const { signUp } = useSignUp();
  const [step, setStep] = useState<EmailStep>('email');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const busy = fetchStatus === 'fetching';

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  const fail = (e: unknown) => {
    log.warn('auth', { code: clerkErrorCode(e) ?? (e as Error)?.message ?? 'erreur' });
    setError(clerkErrorMessage(e));
    return false;
  };

  async function sendCode(address: string): Promise<boolean> {
    const identifier = address.trim().toLowerCase();
    setError(null);
    setEmail(identifier);
    const { error: e1 } = await signIn.create({ identifier, signUpIfMissing: true });
    if (e1) return fail(e1);
    const { error: e2 } = await signIn.emailCode.sendCode();
    if (e2) return fail(e2);
    setCooldown(RESEND_COOLDOWN_S);
    setStep('code');
    return true;
  }

  async function resend(): Promise<boolean> {
    if (cooldown > 0) return false;
    setError(null);
    const { error: e } = await signIn.emailCode.sendCode();
    if (e) return fail(e);
    setCooldown(RESEND_COOLDOWN_S);
    return true;
  }

  /** Laisse la coche s'afficher, puis active la session (l'app bascule d'elle-même). */
  async function finish(finalize: () => Promise<{ error: unknown }>): Promise<boolean> {
    setSuccess(true);
    await new Promise((r) => setTimeout(r, SUCCESS_BEAT_MS));
    const { error: f } = await finalize();
    if (f) {
      setSuccess(false);
      return fail(f);
    }
    return true;
  }

  async function verify(code: string): Promise<boolean> {
    setError(null);
    const { error: e } = await signIn.emailCode.verifyCode({ code: code.trim() });
    if (e) {
      // Compte inexistant : l'e-mail vérifié devient une inscription.
      if (clerkErrorCode(e) === 'sign_up_if_missing_transfer') return transfer();
      return fail(e);
    }
    if (signIn.status === 'complete') return finish(() => signIn.finalize());
    log.warn('auth: sign-in incomplet', { status: signIn.status });
    return fail(new Error('incomplete'));
  }

  async function transfer(): Promise<boolean> {
    const { error: e } = await signUp.create({ transfer: true });
    if (e) return fail(e);
    if (
      signUp.status === 'missing_requirements' &&
      signUp.missingFields.includes('legal_accepted')
    ) {
      const { error: u } = await signUp.update({ legalAccepted: true });
      if (u) return fail(u);
    }
    if (signUp.status === 'complete') return finish(() => signUp.finalize());
    // L'instance réclame un champ que cet écran ne collecte pas (ex. mot de passe) :
    // réglage à corriger côté Clerk, pas côté utilisateur — on le dit clairement.
    log.warn('auth: sign-up incomplet', { status: signUp.status, missing: signUp.missingFields });
    setError(t('auth.errors.signUpBlocked'));
    return false;
  }

  async function restart(): Promise<void> {
    setError(null);
    setStep('email');
    setCooldown(0);
    await signIn.reset();
  }

  return { step, email, error, busy, success, cooldown, sendCode, resend, verify, restart };
}
