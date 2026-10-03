import { ClerkProvider, getClerkInstance, useAuth, useUser } from '@clerk/expo';
import { resourceCache } from '@clerk/expo/resource-cache';
import { tokenCache } from '@clerk/expo/token-cache';
import * as SecureStore from 'expo-secure-store';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

import { log } from '@/lib/log';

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
  /**
   * `true` quand Clerk n'a pas pu se charger (réseau absent ou qui pend) et que la session
   * affichée vient du dernier état connu sur cet appareil. Les appels au proxy échoueront en
   * erreur réseau jusqu'au retour de Clerk.
   */
  offline?: boolean;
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

/**
 * Temps laissé à Clerk pour se charger avant de passer en mode hors ligne. Avec le cache de
 * ressources, une coupure franche se résout bien avant (Clerk retombe sur sa copie locale) ;
 * ce délai couvre le réseau qui pend (portail captif, signal très faible).
 */
export const OFFLINE_GRACE_MS = 6_000;

/** Dernière session connue sur l'appareil (trousseau), pour démarrer hors ligne. */
const LAST_SESSION_KEY = 'praktis.lastSession';

interface LastSession {
  userId: string;
  email: string | null;
}

function readLastSession(): LastSession | null {
  try {
    const raw = SecureStore.getItem(LAST_SESSION_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<LastSession>;
    return typeof v.userId === 'string' ? { userId: v.userId, email: v.email ?? null } : null;
  } catch {
    return null;
  }
}

function writeLastSession(v: LastSession | null): void {
  const op = v
    ? SecureStore.setItemAsync(LAST_SESSION_KEY, JSON.stringify(v))
    : SecureStore.deleteItemAsync(LAST_SESSION_KEY);
  op.catch((e: unknown) => log.handled(e, { where: 'auth.lastSession' }));
}

/**
 * Options du singleton Clerk, communes au fournisseur et au lecteur de jeton. Le cache de
 * ressources (expo-secure-store) garde une copie de l'environnement et du client : hors ligne,
 * clerk-js s'en sert au lieu de rester « pas chargé » indéfiniment (splash figé).
 * `tokenCache` n'y figure pas : le fournisseur installe sa propre version synchronisée, et le
 * repasser ici la remplacerait par la version brute.
 */
function clerkOptions(publishableKey: string) {
  return { publishableKey, __experimental_resourceCache: resourceCache };
}

let tokenGetterInstalled = false;

/**
 * Les clients IA (hors React) lisent le jeton par l'instance Clerk elle-même, installée dès le
 * premier rendu : un écran enfant qui appelle le proxy dans son effet de montage (avant celui
 * du fournisseur) a déjà le jeton. Sans session, `null` ; session présente mais jeton
 * introuvable, ou Clerk pas encore chargé (démarrage hors ligne) : une erreur, que les clients
 * traduisent en erreur réseau plutôt que d'envoyer la requête sans jeton.
 */
function installTokenGetter(publishableKey: string) {
  if (tokenGetterInstalled) return;
  tokenGetterInstalled = true;
  setSessionTokenGetter(async (opts) => {
    const clerk = getClerkInstance(clerkOptions(publishableKey));
    if (clerk.loaded === false) throw new Error('clerk: session pas encore restaurée');
    const session = clerk.session;
    if (!session) return null;
    return (await session.getToken(opts?.skipCache ? { skipCache: true } : undefined)) ?? null;
  });
}

/** Monte Clerk si une clé publique est fournie, sinon expose une session « sans compte ». */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const key = clerkPublishableKey();
  if (!key) return <SessionContext.Provider value={NO_ACCOUNT}>{children}</SessionContext.Provider>;
  installTokenGetter(key);
  return (
    <ClerkProvider {...clerkOptions(key)} tokenCache={tokenCache}>
      <ClerkSession>{children}</ClerkSession>
    </ClerkProvider>
  );
}

function ClerkSession({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn, userId, signOut } = useAuth();
  const { user } = useUser();
  const signedIn = !!isSignedIn;
  const email = user?.primaryEmailAddress?.emailAddress ?? null;

  // Lu une fois : c'est l'état d'avant ce lancement qui sert de repli.
  const [lastSession] = useState(readLastSession);
  const [graceOver, setGraceOver] = useState(false);

  useEffect(() => {
    if (isLoaded) return;
    const id = setTimeout(() => setGraceOver(true), OFFLINE_GRACE_MS);
    return () => clearTimeout(id);
  }, [isLoaded]);

  // Mémorise la session dès que Clerk la confirme ; l'oublie à la déconnexion.
  useEffect(() => {
    if (!isLoaded) return;
    writeLastSession(signedIn && userId ? { userId, email } : null);
  }, [isLoaded, signedIn, userId, email]);

  const offline = !isLoaded && graceOver;
  useEffect(() => {
    if (offline) log.warn('auth: Clerk non chargé, démarrage hors ligne', { known: !!lastSession });
  }, [offline, lastSession]);

  const value = useMemo<SessionState>(() => {
    const actions = {
      signOut: async () => {
        await signOut();
      },
      deleteAccount: async () => {
        if (!user) throw new Error('no user');
        await user.delete();
      },
    };
    if (offline) {
      // Repli hors ligne. Connecté au dernier lancement → les écrans locaux s'ouvrent (les
      // données sont sur l'appareil). Sinon → écran de connexion, dont les actions attendent
      // que Clerk soit chargé. Dès que Clerk répond, son verdict remplace ce repli : une session
      // révoquée renvoie aussitôt vers la connexion.
      return {
        configured: true,
        loaded: true,
        signedIn: !!lastSession,
        userId: lastSession?.userId ?? null,
        email: lastSession?.email ?? null,
        offline: true,
        ...actions,
      };
    }
    return {
      configured: true,
      loaded: isLoaded,
      signedIn,
      userId: userId ?? null,
      email,
      ...actions,
    };
  }, [offline, lastSession, isLoaded, signedIn, userId, email, signOut, user]);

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
