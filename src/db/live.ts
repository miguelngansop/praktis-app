import { useMemo } from 'react';
import { create } from 'zustand';

/**
 * Version de la base : incrémentée après chaque écriture via les repos, pour que
 * les écrans relisent. Plus simple et prévisible que le change-listener SQLite.
 */
export const useDbVersion = create<{ version: number; bump: () => void }>((set) => ({
  version: 0,
  bump: () => set((s) => ({ version: s.version + 1 })),
}));

export function bumpDb(): void {
  useDbVersion.getState().bump();
}

/** Une méthode dont le nom commence autrement est une écriture : nommer les lectures en conséquence. */
const READ_PREFIX = /^(get|list|stats|total|ensure)/;

/**
 * Enveloppe un repo : toute méthode non-lecture déclenche `bumpDb` après exécution.
 * Le bump est différé en microtâche : une écriture faite pendant un rendu (ex. session
 * ouverte dans un initialiseur `useState`) ne doit pas notifier d'autres composants en
 * plein rendu (avertissement React « Cannot update a component while rendering »).
 */
export function withLive<T extends object>(repo: T): T {
  return new Proxy(repo, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver) as unknown;
      if (typeof value !== 'function' || READ_PREFIX.test(String(prop))) return value;
      return (...args: unknown[]) => {
        const out = (value as (...a: unknown[]) => unknown).apply(target, args);
        if (out instanceof Promise) return out.finally(bumpDb);
        queueMicrotask(bumpDb);
        return out;
      };
    },
  });
}

/** Relit `read()` à chaque écriture BD (et quand `deps` changent). */
export function useLive<T>(read: () => T, deps: unknown[] = []): T {
  const version = useDbVersion((s) => s.version);
  const depsKey = JSON.stringify(deps);
  // `read` est volontairement hors dépendances : c'est une lecture BD, relue via `version`.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => read(), [version, depsKey]);
}
