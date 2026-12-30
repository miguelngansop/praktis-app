import { createClerkClient } from '@clerk/backend';

import type { Identity } from './auth.js';

/**
 * Comptes de test Clerk (`…+clerk_test@…`) : une instance en « test mode » les crée sans vraie
 * vérification de l'adresse. Le quota par compte ne protège alors plus le budget global du
 * service (`DAILY_BUDGET_CREDITS`). On les refuse donc là où des crédits seraient dépensés, sauf
 * les adresses déclarées dans `REVIEW_EMAILS`.
 */
const CLERK_TEST_EMAIL_RE = /\+clerk_test@/i;

export function isClerkTestEmail(email: string): boolean {
  return CLERK_TEST_EMAIL_RE.test(email);
}

const normalizeEmail = (email: string) => email.trim().toLowerCase();

/** `REVIEW_EMAILS` : adresses séparées par des virgules, casse et espaces ignorés. */
export function parseEmailList(value: string | undefined): Set<string> {
  return new Set(
    (value ?? '')
      .split(',')
      .map(normalizeEmail)
      .filter((e) => e.length > 0),
  );
}

/** Adresse principale d'un utilisateur Clerk (`undefined` s'il n'en a pas). */
export type EmailLookup = (userId: string) => Promise<string | undefined>;

/** Lecture via l'API Backend de Clerk (demande `CLERK_SECRET_KEY`). */
export function clerkEmailLookup(secretKey: string): EmailLookup {
  const clerk = createClerkClient({ secretKey });
  return async (userId) => {
    const user = await clerk.users.getUser(userId);
    return user.primaryEmailAddress?.emailAddress ?? undefined;
  };
}

export interface EmailResolverOptions {
  lookup: EmailLookup;
  /** Utilisateurs gardés en mémoire (défaut 1000, le plus ancien sort en premier). */
  max?: number;
  /** Durée de vie d'une adresse lue (défaut 1 h : l'adresse principale change rarement). */
  ttlMs?: number;
  /** Après un échec, pas de nouvel essai avant ce délai (défaut 1 min) : Clerk en panne ne doit pas être martelé. */
  failureTtlMs?: number;
  /** Délai maximal d'une lecture (défaut 3 s) : au-delà, on laisse passer la requête. */
  timeoutMs?: number;
  now?: () => number;
  log?: (line: string) => void;
}

export interface EmailResolver {
  emailFor(userId: string): Promise<string | undefined>;
  readonly size: number;
}

/**
 * Adresse principale par utilisateur, avec un cache LRU borné à durée de vie. Une erreur (Clerk
 * injoignable, lent) est journalisée et rend `undefined` : on laisse passer plutôt que de
 * bloquer de vrais utilisateurs pour une panne qui n'est pas la leur.
 */
export function createEmailResolver(opts: EmailResolverOptions): EmailResolver {
  const max = opts.max ?? 1000;
  const ttl = opts.ttlMs ?? 60 * 60_000;
  const failureTtl = opts.failureTtlMs ?? 60_000;
  const timeoutMs = opts.timeoutMs ?? 3000;
  const now = opts.now ?? Date.now;
  const cache = new Map<string, { email: string | undefined; expires: number }>();
  // Une rafale de requêtes du même utilisateur (ouverture de l'app) ne fait qu'une lecture.
  const inflight = new Map<string, Promise<string | undefined>>();

  function remember(userId: string, email: string | undefined, lifetime: number) {
    cache.delete(userId);
    cache.set(userId, { email, expires: now() + lifetime });
    while (cache.size > max) cache.delete(cache.keys().next().value as string);
  }

  async function read(userId: string): Promise<string | undefined> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const email = await Promise.race([
        opts.lookup(userId),
        new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`pas de réponse en ${timeoutMs} ms`)),
            timeoutMs,
          );
        }),
      ]);
      remember(userId, email, ttl);
      return email;
    } catch (e) {
      opts.log?.(
        `comptes de test : adresse de ${userId} illisible (${(e as Error).message}), requête acceptée`,
      );
      remember(userId, undefined, failureTtl);
      return undefined;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async emailFor(userId) {
      const hit = cache.get(userId);
      if (hit && now() < hit.expires) {
        // Rafraîchit l'ordre d'insertion (LRU).
        cache.delete(userId);
        cache.set(userId, hit);
        return hit.email;
      }
      const pending = inflight.get(userId);
      if (pending) return pending;
      const p = read(userId).finally(() => inflight.delete(userId));
      inflight.set(userId, p);
      return p;
    },
    get size() {
      return cache.size;
    },
  };
}

export interface TestAccountPolicy {
  /** Vrai si l'appelant est un compte de test Clerk non autorisé : pas de crédits pour lui. */
  isBlocked(identity: Identity): Promise<boolean>;
  /**
   * Vrai pour une adresse de `REVIEW_EMPTY_EMAILS` : compte de revue dont les crédits du jour
   * sont toujours épuisés, pour montrer l'app à court de crédits. Sans adresse déclarée,
   * aucune lecture : la réponse est immédiate.
   */
  isEmpty(identity: Identity): Promise<boolean>;
}

export interface TestAccountPolicyOptions {
  /** Adresses de revue autorisées malgré `+clerk_test`, déjà normalisées ou non. */
  reviewEmails?: Iterable<string>;
  /** Adresses de revue aux crédits toujours épuisés, autorisées elles aussi malgré `+clerk_test`. */
  emptyEmails?: Iterable<string>;
  /** Repli quand le jeton ne porte pas l'adresse ; absent = jeton seul (`CLERK_JWT_KEY` sans clé secrète). */
  resolver?: EmailResolver;
  log?: (line: string) => void;
}

export function createTestAccountPolicy(opts: TestAccountPolicyOptions = {}): TestAccountPolicy {
  const empty = new Set([...(opts.emptyEmails ?? [])].map(normalizeEmail));
  const allowed = new Set([...(opts.reviewEmails ?? [])].map(normalizeEmail));
  for (const e of empty) allowed.add(e);

  /** Adresse de l'appelant (jeton, sinon Clerk) ; `undefined` en mode appareil ou si Clerk échoue. */
  async function emailOf(identity: Identity): Promise<string | undefined> {
    // Mode appareil (développement) : pas de compte, rien à vérifier.
    if (identity.kind !== 'user' || !identity.userId) return undefined;
    if (identity.email || !opts.resolver) return identity.email;
    try {
      return await opts.resolver.emailFor(identity.userId);
    } catch {
      // Le résolveur ne lève pas, mais une panne ici ne doit jamais bloquer : on laisse passer.
      return undefined;
    }
  }

  return {
    async isBlocked(identity) {
      const email = await emailOf(identity);
      if (!email || !isClerkTestEmail(email)) return false;
      if (allowed.has(normalizeEmail(email))) return false;
      // L'identifiant seulement, jamais l'adresse.
      opts.log?.(`comptes de test : ${identity.userId} refusé (+clerk_test hors REVIEW_EMAILS)`);
      return true;
    },
    async isEmpty(identity) {
      if (!empty.size) return false;
      const email = await emailOf(identity);
      return !!email && empty.has(normalizeEmail(email));
    },
  };
}
