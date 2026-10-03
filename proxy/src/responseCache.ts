/**
 * Cache de réponses en mémoire avec fusion des requêtes identiques en vol.
 *
 * Deux raisons économiques : le client relance une requête après un timeout alors que l'appel
 * OpenAI d'origine continue (et est facturé) ; et « Réessayer » ou une double tape renvoient
 * exactement la même entrée. Une même clé ne déclenche donc qu'un seul appel amont, et sa
 * réponse est resservie pendant `ttlMs`.
 */
export interface ResponseCacheOptions {
  ttlMs: number;
  max: number;
  now?: () => number;
}

export interface CacheOutcome<T> {
  value: T;
  /** `hit` : resservi ; `join` : requête identique déjà en cours ; `miss` : calculé. */
  source: 'hit' | 'join' | 'miss';
}

export interface GetOrComputeOptions {
  /**
   * Erreurs propres à l'appelant qui a lancé le calcul (crédits refusés, compte de test…) : elles
   * ne sont pas transmises aux requêtes identiques qui l'avaient rejoint. Celles-ci retentent
   * pour leur propre compte. Les autres erreurs (panne amont) sont partagées.
   */
  isPrivateError?: (e: unknown) => boolean;
}

export function createResponseCache<T>({ ttlMs, max, now = Date.now }: ResponseCacheOptions) {
  const entries = new Map<string, { value: T; at: number }>();
  const inflight = new Map<string, Promise<T>>();

  function get(key: string): T | undefined {
    const e = entries.get(key);
    if (!e) return undefined;
    if (now() - e.at > ttlMs) {
      entries.delete(key);
      return undefined;
    }
    // Rafraîchit l'ordre d'insertion (LRU).
    entries.delete(key);
    entries.set(key, e);
    return e.value;
  }

  function set(key: string, value: T) {
    entries.set(key, { value, at: now() });
    while (entries.size > max) entries.delete(entries.keys().next().value as string);
  }

  return {
    get,
    set,
    async getOrCompute(
      key: string,
      compute: () => Promise<T>,
      opts: GetOrComputeOptions = {},
    ): Promise<CacheOutcome<T>> {
      for (;;) {
        const cached = get(key);
        if (cached !== undefined) return { value: cached, source: 'hit' };
        const pending = inflight.get(key);
        if (!pending) break;
        try {
          return { value: await pending, source: 'join' };
        } catch (e) {
          // Le refus concernait l'appelant d'origine (ses crédits), pas celui-ci : on recommence
          // pour son propre compte — il rejoindra un autre calcul en cours ou lancera le sien.
          if (!opts.isPrivateError?.(e)) throw e;
        }
      }
      const p = compute()
        .then((value) => {
          set(key, value);
          return value;
        })
        .finally(() => inflight.delete(key));
      inflight.set(key, p);
      return { value: await p, source: 'miss' };
    },
    get size() {
      return entries.size;
    },
  };
}

export type ResponseCache<T> = ReturnType<typeof createResponseCache<T>>;
