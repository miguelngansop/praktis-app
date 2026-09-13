import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import path from 'node:path';

import { createRepos, type Repos } from '@/db/repos';
import * as schema from '@/db/schema';
import type { Db } from '@/db/types';

/** Base SQLite en mémoire avec le même schéma/migrations que l'app, plus des repos déterministes. */
export function createTestDb(opts: { now?: () => number } = {}) {
  const sqlite = new Database(':memory:');
  sqlite.pragma('foreign_keys = ON');
  const db = drizzle(sqlite, { schema });
  migrate(db, { migrationsFolder: path.join(__dirname, '..', 'db', 'migrations') });

  let seq = 0;
  const purged: string[] = [];
  const repos: Repos = createRepos(db as unknown as Db, {
    newId: () => `id-${++seq}`,
    now: opts.now ?? (() => Date.now()),
    purgeAudio: async (paths) => {
      purged.push(...paths);
    },
  });
  return { db: db as unknown as Db, repos, purged, close: () => sqlite.close() };
}
