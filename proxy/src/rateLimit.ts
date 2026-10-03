/**
 * Limite de débit en mémoire, par identité, sur une fenêtre glissante. Sert aux routes gratuites
 * pour l'utilisateur mais payées chez OpenAI (alignement) : pas de crédits, mais pas d'abus.
 */
export interface RateLimiterOptions {
  /** Appels permis par fenêtre. */
  limit: number;
  windowMs: number;
  now?: () => number;
}

export function createRateLimiter({ limit, windowMs, now = Date.now }: RateLimiterOptions) {
  const hits = new Map<string, number[]>();
  let lastSweep = now();

  /** Oublie les identités inactives depuis une fenêtre entière (mémoire bornée). */
  function sweep(t: number) {
    if (t - lastSweep < windowMs) return;
    lastSweep = t;
    for (const [key, times] of hits) if (t - times[times.length - 1]! >= windowMs) hits.delete(key);
  }

  return {
    /** Compte un appel de `key` ; `false` si la limite est atteinte (rien n'est compté). */
    take(key: string): boolean {
      const t = now();
      sweep(t);
      const recent = (hits.get(key) ?? []).filter((at) => t - at < windowMs);
      if (recent.length >= limit) {
        hits.set(key, recent);
        return false;
      }
      recent.push(t);
      hits.set(key, recent);
      return true;
    },
  };
}

export type RateLimiter = ReturnType<typeof createRateLimiter>;
