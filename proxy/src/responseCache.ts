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
    async getOrCompute(key: string, compute: () => Promise<T>): Promise<CacheOutcome<T>> {
      const cached = get(key);
      if (cached !== undefined) return { value: cached, source: 'hit' };
      const pending = inflight.get(key);
      if (pending) return { value: await pending, source: 'join' };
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
