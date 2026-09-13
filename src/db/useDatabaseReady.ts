import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { useMemo } from 'react';

import { db } from './client';
import migrations from './migrations/migrations';
import { repos } from './index';

/**
 * Applique les migrations puis prépare la ligne `settings`. Renvoie `ready`
 * quand l'app peut rendre ses écrans, `error` sinon.
 */
export function useDatabaseReady(): { ready: boolean; error: Error | null } {
  const { success, error } = useMigrations(db, migrations);

  // `ensure` est idempotent : on l'exécute une fois les migrations passées.
  const seeded = useMemo(() => {
    if (!success) return false;
    repos.settings.ensure();
    return true;
  }, [success]);

  return { ready: success && seeded, error: error ?? null };
}
