import { and, asc, eq } from 'drizzle-orm';

import { libraryItems, type LibraryItem, type LibraryLevel, type NewLibraryItem } from '../schema';
import type { Db, RepoDeps } from '../types';

/** Un texte tel que le proxy le sert (`GET /library`). */
export type CatalogItem = Omit<
  NewLibraryItem,
  'language' | 'catalogVersion' | 'position' | 'fetchedAt'
>;

export function makeLibraryRepo(db: Db, deps: RepoDeps) {
  return {
    /** Remplace le catalogue d'une langue par celui reçu (ordre = ordre éditorial). */
    replaceAll(language: string, version: number, items: CatalogItem[]): void {
      const t = deps.now();
      db.transaction((tx) => {
        tx.delete(libraryItems).where(eq(libraryItems.language, language)).run();
        items.forEach((item, position) => {
          tx.insert(libraryItems)
            .values({ ...item, language, catalogVersion: version, position, fetchedAt: t })
            .run();
        });
      });
    },

    list(language: string, level?: LibraryLevel): LibraryItem[] {
      return db
        .select()
        .from(libraryItems)
        .where(
          level
            ? and(eq(libraryItems.language, language), eq(libraryItems.level, level))
            : eq(libraryItems.language, language),
        )
        .orderBy(asc(libraryItems.position))
        .all();
    },

    get(id: string): LibraryItem | null {
      return db.select().from(libraryItems).where(eq(libraryItems.id, id)).get() ?? null;
    },

    /** Version du catalogue en cache pour une langue, ou `null` si jamais chargé. */
    getVersion(language: string): { version: number; fetchedAt: number } | null {
      const row = db
        .select({ version: libraryItems.catalogVersion, fetchedAt: libraryItems.fetchedAt })
        .from(libraryItems)
        .where(eq(libraryItems.language, language))
        .get();
      return row ?? null;
    },
  };
}

export type LibraryRepo = ReturnType<typeof makeLibraryRepo>;
