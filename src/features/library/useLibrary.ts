import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { AiError, getLibraryClient } from '@/ai';
import { repos, useLive, type LibraryItem, type LibraryLevel } from '@/db';
import { log } from '@/lib/log';
import { appVersion } from '@/lib/version';

/** Trois pastilles à l'écran ; le réglage garde un niveau CECR. */
export const LEVEL_GROUPS = [
  { key: 'beginner', levels: ['A1', 'A2'], setting: 'A1' },
  { key: 'intermediate', levels: ['B1'], setting: 'B1' },
  { key: 'advanced', levels: ['B2'], setting: 'B2' },
] as const;
export type LevelGroupKey = (typeof LEVEL_GROUPS)[number]['key'];

export function groupOf(level: LibraryLevel) {
  return LEVEL_GROUPS.find((g) => (g.levels as readonly string[]).includes(level))!;
}

/** Un texte est « nouveau » pendant deux semaines après sa publication. */
export const NEW_DAYS = 14;
export function isNew(item: Pick<LibraryItem, 'publishedAt'>, now = Date.now()): boolean {
  const published = new Date(`${item.publishedAt}T00:00:00`).getTime();
  return now - published < NEW_DAYS * 24 * 3600 * 1000;
}

/** Le catalogue est relu s'il date de plus de six heures. */
const STALE_MS = 6 * 3600 * 1000;
const etags = new Map<string, string | null>();
const inflight = new Map<string, Promise<void>>();

/** Recharge le catalogue d'une langue s'il est absent ou trop vieux (`force` : toujours). */
export async function syncLibrary(language: string, force = false): Promise<void> {
  const cached = repos.library.getVersion(language);
  if (!force && cached && Date.now() - cached.fetchedAt < STALE_MS) return;
  const pending = inflight.get(language);
  if (pending) return pending;
  const settings = repos.settings.get();
  const client = getLibraryClient({ deviceId: settings.deviceId, appVersion: appVersion() });
  const run = (async () => {
    const r = await client.fetch(language, cached ? (etags.get(language) ?? null) : null);
    if (r.status === 'fresh') {
      repos.library.replaceAll(language, r.catalog.version, r.catalog.items);
      etags.set(language, r.etag);
    }
  })().finally(() => inflight.delete(language));
  inflight.set(language, run);
  return run;
}

/**
 * Synchronisation à l'ouverture de l'écran : `loading` seulement tant qu'aucun catalogue n'est
 * en cache (sinon l'ancien reste affiché), `error` seulement si l'écran serait vide sans ça.
 */
export function useLibrarySync(language: string) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<AiError | Error | null>(null);
  const hasCache = useLive(() => repos.library.getVersion(language) !== null, [language]);

  const sync = useCallback(
    async (force = false) => {
      setError(null);
      if (!repos.library.getVersion(language)) setLoading(true);
      try {
        await syncLibrary(language, force);
      } catch (e) {
        (e instanceof AiError ? log.handled : log.error)(e, { where: 'library' });
        setError(e as Error);
      } finally {
        setLoading(false);
      }
    },
    [language],
  );

  useFocusEffect(
    useCallback(() => {
      void sync();
    }, [sync]),
  );

  return { loading: loading && !hasCache, error: hasCache ? null : error, retry: () => sync(true) };
}

export interface LibraryEntry extends LibraryItem {
  /** Entraînement créé depuis ce texte, s'il existe (actif ou archivé). */
  exerciseId: string | null;
  exerciseArchived: boolean;
  isNew: boolean;
}

function entry(item: LibraryItem): LibraryEntry {
  const exercise = repos.exercises.getByLibraryItem(item.id);
  return {
    ...item,
    exerciseId: exercise?.id ?? null,
    exerciseArchived: exercise?.status === 'archived',
    isNew: isNew(item),
  };
}

/** Textes d'une langue pour un groupe de niveaux, dans l'ordre éditorial. */
export function useLibraryItems(language: string, group: LevelGroupKey): LibraryEntry[] {
  return useLive(() => {
    const g = LEVEL_GROUPS.find((x) => x.key === group)!;
    return repos.library
      .list(language)
      .filter((i) => (g.levels as readonly string[]).includes(i.level))
      .map(entry);
  }, [language, group]);
}

export function useLibraryItem(id: string): LibraryEntry | null {
  return useLive(() => {
    const item = repos.library.get(id);
    return item ? entry(item) : null;
  }, [id]);
}

/** Quelques textes pour l'accueil : le niveau de l'utilisateur d'abord, puis les autres. */
export function useLibraryPicks(language: string, level: LibraryLevel, count = 3): LibraryEntry[] {
  return useLive(() => {
    const all = repos.library.list(language);
    const mine = groupOf(level).levels as readonly string[];
    const sorted = [
      ...all.filter((i) => mine.includes(i.level)),
      ...all.filter((i) => !mine.includes(i.level)),
    ];
    return sorted.slice(0, count).map(entry);
  }, [language, level, count]);
}

/** Au retour au premier plan, le catalogue est relu s'il est vieux (sans bloquer). */
export function useLibraryBackgroundSync(language: string) {
  useEffect(() => {
    void syncLibrary(language).catch(() => undefined);
  }, [language]);
}
