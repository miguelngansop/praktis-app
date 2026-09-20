/* Remplace `@/db` en test : mêmes exports, base better-sqlite3 en mémoire. */
import { withLive } from '@/db/live';
import { createTestDb } from '@/test/db';

const env = createTestDb();

export const testDb = env;
export const repos = {
  settings: withLive(env.repos.settings),
  exercises: withLive(env.repos.exercises),
  modelVersions: withLive(env.repos.modelVersions),
  reminders: withLive(env.repos.reminders),
  sessions: withLive(env.repos.sessions),
  library: withLive(env.repos.library),
};
export const db = env.db;
export * from '@/db/schema';
export * from '@/db/selectors';
export { useLive, bumpDb } from '@/db/live';
