/** Plan d'un utilisateur : décide du quota quotidien de crédits. */
export type Plan = 'free' | 'pro';

export interface Entitlements {
  /** Plan courant ; `fresh` ignore le cache (juste après un achat). */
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
  fetchFn?: typeof fetch;
  now?: () => number;
  log?: (line: string) => void;
}

interface SubscriberResponse {
  subscriber?: {
    entitlements?: Record<string, { expires_date: string | null }>;
  };
}

/**
 * Lit le droit `pro` de l'abonné dans RevenueCat (`GET /v1/subscribers/{id}`), avec un cache
 * court : chaque appel IA ne déclenche pas une requête, et un achat est vu au plus tard 5 min
 * après (immédiatement si l'app demande `fresh`). Une erreur réseau retombe sur `free`, sans
 * bloquer l'utilisateur.
 */
export function createRevenueCatEntitlements(opts: RevenueCatOptions): Entitlements {
  const entitlement = opts.entitlement ?? 'praktis_pro';
  const ttl = opts.ttlMs ?? 5 * 60_000;
  const fetchFn = opts.fetchFn ?? fetch;
  const now = opts.now ?? Date.now;
  const cache = new Map<string, { plan: Plan; at: number }>();

  async function lookup(userId: string): Promise<Plan> {
    const res = await fetchFn(
      `https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(userId)}`,
      { headers: { Authorization: `Bearer ${opts.secretKey}`, Accept: 'application/json' } },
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
      const hit = cache.get(userId);
      if (hit && !o?.fresh && now() - hit.at < ttl) return hit.plan;
      try {
        const plan = await lookup(userId);
        cache.set(userId, { plan, at: now() });
        return plan;
      } catch (e) {
        opts.log?.(`entitlements error ${(e as Error).message}`);
        // On garde l'ancienne valeur si on en a une, sinon gratuit.
        return hit?.plan ?? 'free';
      }
    },
  };
}
