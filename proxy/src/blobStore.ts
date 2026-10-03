import { mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Stockage d'audios adressés par contenu (clé = empreinte des paramètres de synthèse). */
export interface BlobStore {
  get(key: string): Uint8Array | null;
  put(key: string, bytes: Uint8Array): void;
  /** Octets occupés (supervision). */
  size(): number;
  /** Épingle une entrée : elle n'est jamais évincée (audios de la bibliothèque). */
  pin(key: string): void;
}

export function createMemoryBlobStore(maxBytes = 50 * 1024 * 1024): BlobStore {
  const map = new Map<string, Uint8Array>();
  const pinned = new Set<string>();
  let total = 0;
  return {
    get(key) {
      const v = map.get(key);
      if (!v) return null;
      map.delete(key);
      map.set(key, v); // LRU
      return v;
    },
    put(key, bytes) {
      if (map.has(key)) return;
      map.set(key, bytes);
      total += bytes.byteLength;
      for (const oldest of map.keys()) {
        if (total <= maxBytes || map.size <= 1) break;
        if (pinned.has(oldest)) continue;
        total -= map.get(oldest)!.byteLength;
        map.delete(oldest);
      }
    },
    size: () => total,
    pin: (key) => {
      if (map.has(key)) pinned.add(key);
    },
  };
}

/**
 * Cache disque : un fichier `<clé><ext>` par entrée (`.mp3` pour les audios, `.json` pour les
 * alignements), éviction LRU (date d'accès) au-delà de `maxBytes`. L'index est reconstruit au
 * démarrage à partir du dossier.
 */
export function createDiskBlobStore(
  dir: string,
  maxBytes = 200 * 1024 * 1024,
  ext = '.mp3',
): BlobStore {
  mkdirSync(dir, { recursive: true });
  const index = new Map<string, number>(); // clé → taille, ordre = LRU
  const pinned = new Set<string>();
  let total = 0;
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(ext)) continue;
    try {
      const st = statSync(join(dir, name));
      index.set(name.slice(0, -ext.length), st.size);
      total += st.size;
    } catch {
      // fichier disparu entre-temps
    }
  }

  function evict() {
    for (const oldest of [...index.keys()]) {
      if (total <= maxBytes || index.size <= 1) break;
      if (pinned.has(oldest)) continue;
      total -= index.get(oldest) ?? 0;
      index.delete(oldest);
      try {
        unlinkSync(join(dir, `${oldest}${ext}`));
      } catch {
        // déjà supprimé
      }
    }
  }

  return {
    get(key) {
      const size = index.get(key);
      if (size === undefined) return null;
      try {
        const bytes = readFileSync(join(dir, `${key}${ext}`));
        index.delete(key);
        index.set(key, size);
        return new Uint8Array(bytes);
      } catch {
        index.delete(key);
        total -= size;
        return null;
      }
    },
    put(key, bytes) {
      if (index.has(key)) return;
      try {
        writeFileSync(join(dir, `${key}${ext}`), bytes);
      } catch (e) {
        console.warn('tts cache: écriture impossible', (e as Error).message);
        return;
      }
      index.set(key, bytes.byteLength);
      total += bytes.byteLength;
      evict();
    },
    size: () => total,
    pin: (key) => {
      if (index.has(key)) pinned.add(key);
    },
  };
}
