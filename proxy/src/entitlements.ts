/** Plan d'un utilisateur : décide du quota quotidien de crédits. */
export type Plan = 'free' | 'pro';

export interface Entitlements {
  /**
   * Plan courant ; `fresh` ignore le cache (juste après un achat), au plus une fois par minute et
   * par utilisateur.
   */
  planFor(userId: string, opts?: { fresh?: boolean }): Promise<Plan>;
}

/** Tout le monde au même plan (sans RevenueCat, ou tests). */
export function createStaticEntitlements(plan: Plan = 'free'): Entitlements {
  return { planFor: async () => plan };
}

export interface RevenueCatOptions {
  /** Clé secrète de l'API REST v1 (`sk_…`), jamais la clé publique de l'app. */
  secretKey: string;
  /** Identifiant du droit qui donne le plan Pro (défaut `pro`). */
  entitlement?: string;
  /** Durée de cache par utilisateur (défaut 5 min). */
  ttlMs?: number;
  /** Utilisateurs gardés en cache (défaut 10 000, le moins récemment vu sort en premier). */
  max?: number;
  /** Délai maximal d'une lecture RevenueCat (défaut 3 s). */
  timeoutMs?: number;
  /** Après un échec, pas de nouvel essai avant ce délai (défaut 30 s). */
  retryMs?: number;
  /** Intervalle minimal entre deux rafraîchissements forcés d'un même utilisateur (défaut 1 min). */
  forcedRefreshMs?: number;
  fetchFn?: typeof fetch;
  now?: () => number;
  log?: (line: string) => void;
}

interface SubscriberResponse {
  subscriber?: {
    entitlements?: Record<string, { expires_date: string | null }>;
  };
}

interface CachedPlan {
  plan: Plan;
  expires: number;
  /** Dernier rafraîchissement forcé (`/credits?refresh=1`). */
  forcedAt?: number;
}

/**
 * Lit le droit `pro` de l'abonné dans RevenueCat (`GET /v1/subscribers/{id}`), avec un cache
 * court : chaque appel IA ne déclenche pas une requête, et un achat est vu au plus tard 5 min
 * après (immédiatement si l'app demande `fresh`). Une erreur réseau ou une lenteur (> 3 s)
 * retombe sur la dernière valeur connue, sinon `free`, sans bloquer l'utilisateur.
 *
 * `fresh` est limité à un appel par minute et par utilisateur : sans ça, `/credits?refresh=1`
 * en boucle ferait autant d'appels RevenueCat, jusqu'à épuiser le quota d'API du projet — et
 * tout le monde retomberait au plan gratuit.
 */
export function createRevenueCatEntitlements(opts: RevenueCatOptions): Entitlements {
  const entitlement = opts.entitlement ?? 'praktis_pro';
  const ttl = opts.ttlMs ?? 5 * 60_000;
  const max = opts.max ?? 10_000;
  const timeoutMs = opts.timeoutMs ?? 3000;
  const retryMs = opts.retryMs ?? 30_000;
  const forcedRefreshMs = opts.forcedRefreshMs ?? 60_000;
  const fetchFn = opts.fetchFn ?? fetch;
  const now = opts.now ?? Date.now;
  // Borné : un utilisateur par entrée, le moins récemment vu sort en premier (ordre d'insertion).
  const cache = new Map<string, CachedPlan>();

  function remember(userId: string, entry: CachedPlan) {
    cache.delete(userId);
    cache.set(userId, entry);
    while (cache.size > max) cache.delete(cache.keys().next().value as string);
  }

  async function lookup(userId: string): Promise<Plan> {
    const res = await fetchFn(
      `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`,
      {
        headers: { Authorization: `Bearer ${opts.secretKey}`, Accept: 'application/json' },
        // Sans délai, une API lente bloquerait chaque requête IA de l'utilisateur.
        signal: AbortSignal.timeout(timeoutMs),
      },
    );
    if (!res.ok) throw new Error(`RevenueCat HTTP ${res.status}`);
    const json = (await res.json()) as SubscriberResponse;
    const e = json.subscriber?.entitlements?.[entitlement];
    if (!e) return 'free';
    // `expires_date` inclut la période de grâce ; `null` = accès à vie.
    if (e.expires_date === null) return 'pro';
    return new Date(e.expires_date).getTime() > now() ? 'pro' : 'free';
  }

  return {
    async planFor(userId, o) {
      const t = now();
      const hit = cache.get(userId);
      const force =
        !!o?.fresh && (hit?.forcedAt === undefined || t - hit.forcedAt >= forcedRefreshMs);
      const forcedAt = force ? t : hit?.forcedAt;
      if (hit && !force && t < hit.expires) {
        remember(userId, hit);
        return hit.plan;
      }
      try {
        const plan = await lookup(userId);
        remember(userId, { plan, expires: now() + ttl, forcedAt });
        return plan;
      } catch (e) {
        const err = e as Error;
        const reason =
          err.name === 'TimeoutError' ? `pas de réponse en ${timeoutMs} ms` : err.message;
        opts.log?.(`entitlements error ${reason}`);
        // On garde l'ancienne valeur si on en a une, sinon gratuit ; nouvel essai dans 30 s.
        const plan = hit?.plan ?? 'free';
        remember(userId, { plan, expires: now() + retryMs, forcedAt });
        return plan;
      }
    },
  };
}
