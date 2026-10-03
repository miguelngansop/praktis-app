import { sql } from 'drizzle-orm';
import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { join } from 'node:path';
import postgres from 'postgres';

import * as schema from './schema.js';

/**
 * Base Drizzle indépendante du driver : `postgres` en production, PGlite (Postgres en
 * processus) dans les tests. Le code métier ne connaît que ce type.
 */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

/** Dossier des migrations générées par drizzle-kit (à côté de `src/`, livré avec le code). */
export const MIGRATIONS_DIR = join(process.cwd(), 'drizzle');

export interface Connection {
  db: Db;
  /** Sonde de disponibilité (`/ready`) : un aller-retour réel avec la base. */
  ping(): Promise<void>;
  close(): Promise<void>;
}

/** `select 1` : la base répond, quel que soit le driver. */
export async function pingDb(db: Db): Promise<void> {
  await db.execute(sql`select 1`);
}

/**
 * Ouvre la base, attend qu'elle réponde (au premier déploiement, Postgres peut démarrer après
 * le proxy) et applique les migrations. Pool volontairement petit : un seul proxy, < 50
 * utilisateurs, et le plafond mémoire de Postgres est bas.
 */
export async function connect(
  url: string,
  opts: { attempts?: number; log?: (line: string) => void } = {},
): Promise<Connection> {
  const client = postgres(url, {
    max: 5,
    idle_timeout: 30,
    connect_timeout: 10,
    onnotice: () => {},
  });
  const db = drizzle(client, { schema });
  const attempts = opts.attempts ?? 10;
  for (let i = 1; ; i++) {
    try {
      await db.execute(sql`select 1`);
      break;
    } catch (e) {
      if (i >= attempts) {
        await client.end({ timeout: 1 });
        throw new Error(`Postgres injoignable après ${attempts} essais : ${(e as Error).message}`);
      }
      opts.log?.(`postgres : essai ${i}/${attempts} échoué, nouvel essai dans 2 s`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
  return { db, ping: () => pingDb(db), close: () => client.end({ timeout: 5 }) };
}
