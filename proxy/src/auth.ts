import { verifyToken } from '@clerk/backend';

/**
 * Identité d'une requête : un utilisateur Clerk (jeton de session vérifié) ou, sans Clerk
 * configuré, l'appareil (`X-Device-Id`). `subject` est la clé des compteurs de crédits.
 */
export interface Identity {
  subject: string;
  kind: 'user' | 'device';
  /** Identifiant Clerk (`user_…`) — sert à interroger RevenueCat. */
  userId?: string;
  /**
   * Adresse principale, quand le jeton de session la porte (revendication `email` ajoutée au
   * modèle de jeton dans Clerk : `{{user.primary_email_address}}`). Signée avec le jeton, donc
   * fiable ; absente, on la demande à l'API Clerk (voir `testAccounts.ts`).
   */
  email?: string;
}

export type IdentifyResult = Identity | { error: 'unauthenticated' | 'device' };

export interface Authenticator {
  identify(headers: { authorization?: string; deviceId?: string }): Promise<IdentifyResult>;
}

const DEVICE_ID_RE = /^[A-Za-z0-9-]{8,64}$/;

export function isValidDeviceId(id: string | undefined): id is string {
  return !!id && DEVICE_ID_RE.test(id);
}

/** Sans Clerk : l'appareil est l'identité (mode développement / démo). */
export function createDeviceAuth(): Authenticator {
  return {
    async identify({ deviceId }) {
      if (!isValidDeviceId(deviceId)) return { error: 'device' };
      return { subject: deviceId, kind: 'device' };
    },
  };
}

export interface ClerkAuthOptions {
  /** `CLERK_SECRET_KEY` : vérification via le JWKS de l'instance (mise en cache par le SDK). */
  secretKey?: string;
  /** `CLERK_JWT_KEY` (PEM) : vérification hors ligne, sans appel réseau. */
  jwtKey?: string;
  /** Pour les tests. */
  verify?: (token: string) => Promise<{ sub: string; email?: string }>;
  log?: (line: string) => void;
}

/**
 * Avec Clerk : `Authorization: Bearer <jeton de session>` obligatoire. L'appareil reste exigé
 * (validation du format, comme avant) mais les crédits sont comptés par utilisateur : le même
 * compte sur deux téléphones partage un seul solde.
 */
export function createClerkAuth(opts: ClerkAuthOptions): Authenticator {
  const verify =
    opts.verify ??
    (async (token: string) => {
      const payload = await verifyToken(token, {
        secretKey: opts.secretKey,
        jwtKey: opts.jwtKey,
      });
      // Revendication personnalisée, absente du jeton par défaut : on ne la prend que si c'est
      // bien une chaîne.
      const email = typeof payload.email === 'string' && payload.email ? payload.email : undefined;
      return { sub: payload.sub, email };
    });

  return {
    async identify({ authorization, deviceId }) {
      if (!isValidDeviceId(deviceId)) return { error: 'device' };
      const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
      if (!token) {
        opts.log?.('auth: aucun jeton');
        return { error: 'unauthenticated' };
      }
      try {
        const { sub, email } = await verify(token);
        if (!sub) return { error: 'unauthenticated' };
        return { subject: `u:${sub}`, kind: 'user', userId: sub, ...(email ? { email } : {}) };
      } catch (e) {
        // Jamais le jeton lui-même : seulement la raison du refus.
        opts.log?.(`auth: jeton refusé (${(e as Error).message})`);
        return { error: 'unauthenticated' };
      }
    },
  };
}
