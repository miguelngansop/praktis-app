import { inArray, sql } from 'drizzle-orm';

import { createMemoryUsageStore, type UsageStore } from '../usageStore.js';
import type { Db } from './client.js';
import { usageCounters } from './schema.js';

/**
 * Compteurs de crédits persistés dans Postgres, en écriture différée : les lectures et les
 * réservations restent en mémoire (aucune latence ajoutée aux requêtes), les changements
 * partent en base par lots, une seconde plus tard, et à l'arrêt (`flush`).
 *
 * Correct tant qu'il n'y a qu'un seul proxy — ce que le volume impose déjà (Railway refuse les
 * réplicas sur un service avec volume).
 */
export async function createPgUsageStore(
  db: Db,
  opts: {
    flushDelayMs?: number;
    /** Compteurs à importer si la table est vide (ancien `usage.json`). */
    seed?: () => Record<string, number> | null;
    log?: (line: string) => void;
  } = {},
): Promise<UsageStore & { flush(): Promise<void> }> {
  const memory = createMemoryUsageStore();
  const keys = new Set<string>();

  let rows = await db
    .select({ key: usageCounters.key, value: usageCounters.value })
    .from(usageCounters);
  if (!rows.length && opts.seed) {
    const legacy = Object.entries(opts.seed() ?? {})
      .filter(([, v]) => Number.isFinite(v) && v > 0)
      .map(([key, value]) => ({ key, value: Math.round(value) }));
    if (legacy.length) {
      await db.insert(usageCounters).values(legacy).onConflictDoNothing();
      rows = legacy;
      opts.log?.(`crédits : ${legacy.length} compteurs importés depuis usage.json`);
    }
  }
  for (const { key, value } of rows) {
    memory.add(key, value);
    keys.add(key);
  }

  const dirty = new Set<string>();
  const removed = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let chain: Promise<void> = Promise.resolve();
  let failing = false;

  function schedule() {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      void flush();
    }, opts.flushDelayMs ?? 1000);
    timer.unref?.();
  }

  function flush(): Promise<void> {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    chain = chain.then(async () => {
      const upserts = [...dirty].map((key) => ({ key, value: memory.get(key) }));
      const deletes = [...removed];
      dirty.clear();
      removed.clear();
      if (!upserts.length && !deletes.length) return;
      try {
        if (upserts.length)
          await db
            .insert(usageCounters)
            .values(upserts)
            .onConflictDoUpdate({
              target: usageCounters.key,
              set: { value: sql`excluded.value`, updatedAt: sql`now()` },
            });
        if (deletes.length)
          await db.delete(usageCounters).where(inArray(usageCounters.key, deletes));
        if (failing) opts.log?.('crédits : écriture en base rétablie');
        failing = false;
      } catch (e) {
        // Rien n'est perdu : les clés repartent dans la file pour le prochain essai.
        for (const { key } of upserts) if (!removed.has(key)) dirty.add(key);
        for (const key of deletes) if (!dirty.has(key)) removed.add(key);
        if (!failing) opts.log?.(`crédits : écriture en base impossible (${(e as Error).message})`);
        failing = true;
        schedule();
      }
    });
    return chain;
  }

  return {
    get: memory.get,
    add(key, delta) {
      const v = memory.add(key, delta);
      keys.add(key);
      dirty.add(key);
      removed.delete(key);
      schedule();
      return v;
    },
    prune(keep) {
      for (const key of [...keys]) {
        if (keep(key)) continue;
        keys.delete(key);
        dirty.delete(key);
        removed.add(key);
      }
      memory.prune(keep);
      schedule();
    },
    flush,
  };
}
