/* Mock Jest de @clerk/expo : session pilotable, flux e-mail/code scriptable. */
import React from 'react';

export const __auth = {
  isLoaded: true,
  isSignedIn: false,
  userId: null as string | null,
  email: null as string | null,
  token: 'tok' as string | null,
};
type Result = { error: Error | null };
const ok = () => jest.fn(async (): Promise<Result> => ({ error: null }));

export const __signIn = {
  status: 'needs_first_factor' as string,
  create: ok(),
  emailCode: { sendCode: ok(), verifyCode: ok() },
  finalize: ok(),
  reset: ok(),
};
export const __signUp = {
  status: 'complete' as string,
  missingFields: [] as string[],
  create: ok(),
  update: ok(),
  finalize: ok(),
};
export const __sso = { startSSOFlow: jest.fn(async () => ({ createdSessionId: 'sess_1' })) };

export const ClerkProvider = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
export const useAuth = () => ({
  isLoaded: __auth.isLoaded,
  isSignedIn: __auth.isSignedIn,
  userId: __auth.userId,
  getToken: async () => __auth.token,
  signOut: jest.fn(async () => {
    __auth.isSignedIn = false;
    __auth.userId = null;
  }),
});
export const useUser = () => ({
  user: __auth.email ? { primaryEmailAddress: { emailAddress: __auth.email } } : null,
});
export const useSignIn = () => ({ signIn: __signIn, errors: { fields: {} }, fetchStatus: 'idle' });
export const useSignUp = () => ({ signUp: __signUp, errors: { fields: {} }, fetchStatus: 'idle' });
export const useSSO = () => __sso;

export class ClerkAPIResponseError extends Error {
  clerkError = true;
  constructor(public errors: { code: string; message: string; longMessage?: string }[]) {
    super(errors[0]?.message ?? 'clerk');
  }
}
export const isClerkAPIResponseError = (e: unknown): e is ClerkAPIResponseError =>
  !!e && typeof e === 'object' && (e as { clerkError?: boolean }).clerkError === true;
export const tokenCache = {};
export const getClerkInstance = () => ({
  session: __auth.isSignedIn ? { getToken: async () => __auth.token } : null,
});
