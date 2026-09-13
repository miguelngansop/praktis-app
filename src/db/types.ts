import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';

import type * as schema from './schema';

/**
 * Base synchrone Drizzle indépendante du driver : `expo-sqlite` dans l'app,
 * `better-sqlite3` dans les tests. Les repos ne connaissent que ce type.
 */
export type Db = BaseSQLiteDatabase<'sync', unknown, typeof schema>;

/** Dépendances injectées dans les repos (isolées pour les tests). */
export interface RepoDeps {
  newId: () => string;
  now: () => number;
  /** Supprime des fichiers audio (chemins relatifs) ; no-op en test. */
  purgeAudio: (paths: string[]) => Promise<void>;
}
