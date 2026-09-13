import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

/** Compteurs de consommation (clé → crédits utilisés). */
export interface UsageStore {
  get(key: string): number;
  add(key: string, delta: number): number;
  /** Supprime les clés qui ne satisfont pas `keep` (nettoyage des jours passés). */
  prune(keep: (key: string) => boolean): void;
}

export function createMemoryUsageStore(): UsageStore {
  const map = new Map<string, number>();
  return {
    get: (k) => map.get(k) ?? 0,
    add(k, delta) {
      const v = Math.max(0, (map.get(k) ?? 0) + delta);
      map.set(k, v);
      return v;
    },
    prune(keep) {
      for (const k of [...map.keys()]) if (!keep(k)) map.delete(k);
    },
  };
}

/**
 * Compteurs persistés dans un fichier JSON (écriture différée) : un redémarrage du proxy
 * ne remet pas les crédits à zéro. Un seul process ; passer à Redis pour un scale-out.
 */
export function createFileUsageStore(path: string, flushDelayMs = 1000): UsageStore {
  const memory = createMemoryUsageStore();
  let data: Record<string, number> = {};
  try {
    data = JSON.parse(readFileSync(path, 'utf8')) as Record<string, number>;
  } catch {
    // premier démarrage ou fichier illisible : on repart de zéro
  }
  for (const [k, v] of Object.entries(data)) memory.add(k, v);

  let timer: ReturnType<typeof setTimeout> | null = null;
  const snapshot = new Map<string, number>(Object.entries(data));

  function scheduleFlush() {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      try {
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, JSON.stringify(Object.fromEntries(snapshot)));
      } catch (e) {
        console.warn('usage store: écriture impossible', (e as Error).message);
      }
    }, flushDelayMs);
    // Ne retient pas le process à l'arrêt.
    timer.unref?.();
  }

  return {
    get: memory.get,
    add(k, delta) {
      const v = memory.add(k, delta);
      snapshot.set(k, v);
      scheduleFlush();
      return v;
    },
    prune(keep) {
      memory.prune(keep);
      for (const k of [...snapshot.keys()]) if (!keep(k)) snapshot.delete(k);
      scheduleFlush();
    },
  };
}
