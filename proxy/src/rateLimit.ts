/** Quota mémoire par appareil et par jour (suffisant pour un seul process ; Redis si scale-out). */
export function createRateLimiter(dailyQuota: number, now: () => number = Date.now) {
  const buckets = new Map<string, { day: string; count: number }>();

  function dayKey(): string {
    return new Date(now()).toISOString().slice(0, 10);
  }

  return {
    /** Renvoie `true` si l'appel est autorisé et l'enregistre. */
    take(deviceId: string): boolean {
      const day = dayKey();
      const b = buckets.get(deviceId);
      if (!b || b.day !== day) {
        buckets.set(deviceId, { day, count: 1 });
        return true;
      }
      if (b.count >= dailyQuota) return false;
      b.count += 1;
      return true;
    },
    remaining(deviceId: string): number {
      const b = buckets.get(deviceId);
      if (!b || b.day !== dayKey()) return dailyQuota;
      return Math.max(0, dailyQuota - b.count);
    },
  };
}

export type RateLimiter = ReturnType<typeof createRateLimiter>;
