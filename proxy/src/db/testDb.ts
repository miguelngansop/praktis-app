import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';

import { MIGRATIONS_DIR, type Db } from './client.js';
import * as schema from './schema.js';

/**
 * Postgres en processus (PGlite, WASM) pour les tests : vraies requêtes, vraies transactions,
 * mêmes migrations qu'en production, sans serveur ni réseau.
 */
export async function createTestDb(): Promise<{ db: Db; close: () => Promise<void> }> {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
  return { db: db as unknown as Db, close: () => client.close() };
}
