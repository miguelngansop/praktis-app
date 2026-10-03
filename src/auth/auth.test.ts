import { __setEnv } from '@/lib/env';
import { ClerkAPIResponseError } from '@/test/mocks/clerk-expo';

import { ssoProviders } from './config';
import { clerkErrorCode, clerkErrorMessage } from './errors';
import { getSessionToken, setSessionTokenGetter } from './token';

describe('jeton de session', () => {
  afterEach(() => setSessionTokenGetter(null));

  it('vaut null sans session, sinon ce que le fournisseur renvoie', async () => {
    expect(await getSessionToken()).toBeNull();
    setSessionTokenGetter(async (o) => (o?.skipCache ? 'frais' : 'jwt'));
    expect(await getSessionToken()).toBe('jwt');
    expect(await getSessionToken({ skipCache: true })).toBe('frais');
    setSessionTokenGetter(async () => null);
    expect(await getSessionToken()).toBeNull();
  });

  it('remonte l’échec quand une session existe : pas de requête sans jeton', async () => {
    setSessionTokenGetter(async () => {
      throw new Error('hors ligne');
    });
    await expect(getSessionToken()).rejects.toThrow('hors ligne');
  });
});

describe('erreurs Clerk', () => {
  it('traduit les codes connus, relaie le message long sinon', () => {
    const wrong = new ClerkAPIResponseError([{ code: 'form_code_incorrect', message: 'x' }]);
    expect(clerkErrorMessage(wrong)).toBe('Code incorrect. Vérifie et réessaie.');
    expect(clerkErrorCode(wrong)).toBe('form_code_incorrect');
    const other = new ClerkAPIResponseError([
      { code: 'unknown_thing', message: 'court', longMessage: 'Message long de Clerk.' },
    ]);
    expect(clerkErrorMessage(other)).toBe('Message long de Clerk.');
    expect(clerkErrorMessage(new Error('Network request failed'))).toMatch(/connexion/i);
    expect(clerkErrorMessage(new Error('?'))).toMatch(/Réessaie/);
    expect(clerkErrorCode(new Error('?'))).toBeUndefined();
  });
});

describe('fournisseurs SSO', () => {
  afterEach(() => __setEnv(null));
  it('lit EXPO_PUBLIC_CLERK_SSO et ignore l’inconnu', () => {
    __setEnv({ EXPO_PUBLIC_CLERK_SSO: 'apple, Google,facebook' });
    expect(ssoProviders()).toEqual(['apple', 'google']);
    __setEnv({ EXPO_PUBLIC_CLERK_SSO: '' });
    expect(ssoProviders()).toEqual([]);
  });
});
