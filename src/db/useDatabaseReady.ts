import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { useCallback, useEffect, useState } from 'react';

import { log } from '@/lib/log';

import { db } from './client';
import migrations from './migrations/migrations';
import { repos } from './index';

interface DbState {
  ready: boolean;
  error: Error | null;
}

/**
 * Applique les migrations puis prépare la ligne `settings`. Renvoie `ready` quand l'app peut
 * rendre ses écrans, `error` sinon, et `retry` pour relancer l'ouverture (base verrouillée,
 * disque plein libéré entre-temps…) sans forcer l'utilisateur à tuer l'app.
 * Équivalent de `useMigrations` de drizzle, qui ne sait pas recommencer.
 */
export function useDatabaseReady(): DbState & { retry: () => void } {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<DbState>({ ready: false, error: null });

  useEffect(() => {
    let alive = true;
    migrate(db, migrations)
      .then(() => {
        // `ensure` est idempotent : on l'exécute une fois les migrations passées.
        repos.settings.ensure();
        if (alive) setState({ ready: true, error: null });
      })
      .catch((e: unknown) => {
        const error = e instanceof Error ? e : new Error(String(e));
        // Le détail technique va au journal ; l'écran n'affiche qu'un message traduit.
        log.error(error, { where: 'db.migrations', attempt });
        if (alive) setState({ ready: false, error });
      });
    return () => {
      alive = false;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ ready: false, error: null });
    setAttempt((a) => a + 1);
  }, []);

  return { ...state, retry };
}
