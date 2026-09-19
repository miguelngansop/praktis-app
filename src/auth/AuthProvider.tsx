import { ClerkProvider, getClerkInstance, useAuth, useUser } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import React, { createContext, useContext, useMemo } from 'react';

import { clerkPublishableKey } from './config';
import { setSessionTokenGetter } from './token';

/** Session lue par l'app : indépendante de Clerk pour que les écrans se testent sans lui. */
export interface SessionState {
  /** `false` sans clé Clerk : l'app fonctionne sans compte. */
  configured: boolean;
  loaded: boolean;
  signedIn: boolean;
  userId: string | null;
  email: string | null;
  signOut(): Promise<void>;
  /** Supprime le compte Clerk ; la session se ferme d'elle-même. */
  deleteAccount(): Promise<void>;
}

const NO_ACCOUNT: SessionState = {
  configured: false,
  loaded: true,
  signedIn: false,
  userId: null,
  email: null,
  signOut: async () => {},
  deleteAccount: async () => {},
};

const SessionContext = createContext<SessionState>(NO_ACCOUNT);

export function useSession(): SessionState {
  return useContext(SessionContext);
}

let tokenGetterInstalled = false;

/**
 * Les clients IA (hors React) lisent le jeton par l'instance Clerk elle-même, installée dès le
 * premier rendu : un écran enfant qui appelle le proxy dans son effet de montage (avant celui
 * du fournisseur) a déjà le jeton. Sans session, `getToken` renvoie `null`.
 */
function installTokenGetter(publishableKey: string) {
  if (tokenGetterInstalled) return;
  tokenGetterInstalled = true;
  setSessionTokenGetter(async () => {
    const clerk = getClerkInstance({ publishableKey, tokenCache });
    return (await clerk.session?.getToken()) ?? null;
  });
}

/** Monte Clerk si une clé publique est fournie, sinon expose une session « sans compte ». */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const key = clerkPublishableKey();
  if (!key) return <SessionContext.Provider value={NO_ACCOUNT}>{children}</SessionContext.Provider>;
  installTokenGetter(key);
  return (
    <ClerkProvider publishableKey={key} tokenCache={tokenCache}>
      <ClerkSession>{children}</ClerkSession>
    </ClerkProvider>
  );
}

function ClerkSession({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn, userId, signOut } = useAuth();
  const { user } = useUser();
  const signedIn = !!isSignedIn;

  const email = user?.primaryEmailAddress?.emailAddress ?? null;
  const value = useMemo<SessionState>(
    () => ({
      configured: true,
      loaded: isLoaded,
      signedIn,
      userId: userId ?? null,
      email,
      signOut: async () => {
        await signOut();
      },
      deleteAccount: async () => {
        if (!user) throw new Error('no user');
        await user.delete();
      },
    }),
    [isLoaded, signedIn, userId, email, signOut, user],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/** Pour les tests d'écrans : injecte une session. */
export function SessionProvider({
  value,
  children,
}: {
  value: Partial<SessionState>;
  children: React.ReactNode;
}) {
  return (
    <SessionContext.Provider value={{ ...NO_ACCOUNT, ...value }}>
      {children}
    </SessionContext.Provider>
  );
}
