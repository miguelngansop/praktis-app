import { and, asc, desc, eq, sql } from 'drizzle-orm';

import {
  buildCatalog,
  libraryFileSchema,
  libraryItemSchema,
  LibraryValidationError,
  type LibraryCatalog,
  type LibraryItemInput,
  type LibrarySource,
} from '../library.js';
import type { Db } from './client.js';
import {
  libraryCatalogs,
  libraryItems,
  libraryRevisions,
  type ItemStatus,
  type LibraryItemRow,
  type RevisionAction,
} from './schema.js';

/** Un texte tel que l'éditeur le voit : le contenu, plus son état et sa place. */
export type ItemSnapshot = LibraryItemInput & { status: ItemStatus; position: number };

export interface AdminItem extends ItemSnapshot {
  updatedAt: string;
}

export interface Revision {
  id: number;
  itemId: string;
  language: string;
  action: RevisionAction;
  before: ItemSnapshot | null;
  after: ItemSnapshot | null;
  actor: string;
  createdAt: string;
}

export interface WriteResult {
  action: RevisionAction;
  /** Version du catalogue après l'écriture (inchangée si `dryRun`). */
  version: number;
  /** L'état du texte après l'écriture ; `null` s'il a été supprimé. */
  item: ItemSnapshot | null;
  dryRun: boolean;
}

export interface UpsertOptions {
  status?: ItemStatus;
  /** Place dans le catalogue (0 = en tête) ; défaut : inchangée, ou en fin pour un nouveau texte. */
  position?: number;
  /** Valide et renvoie le résultat sans rien enregistrer. */
  dryRun?: boolean;
  actor?: string;
}

export class NotFoundError extends Error {}

/** Édition de la bibliothèque (routes `/admin/library`). */
export interface LibraryAdmin {
  /** Les langues présentes en base, avec leur version et leur nombre de textes. */
  languages(): Promise<{ language: string; version: number; items: number; published: number }[]>;
  list(language: string): Promise<{ version: number; items: AdminItem[] }>;
  upsert(language: string, item: unknown, opts?: UpsertOptions): Promise<WriteResult>;
  remove(
    language: string,
    id: string,
    opts?: { dryRun?: boolean; actor?: string },
  ): Promise<WriteResult>;
  reorder(language: string, ids: string[]): Promise<{ version: number }>;
  revisions(language: string, opts?: { itemId?: string; limit?: number }): Promise<Revision[]>;
  /** Annule une révision : rétablit l'état d'avant (supprime une création, recrée une suppression). */
  revert(revisionId: number): Promise<WriteResult>;
  /** Le catalogue publié au format des fichiers `content/library/<lang>.json`. */
  export(
    language: string,
  ): Promise<{ language: string; version: number; items: LibraryItemInput[] } | undefined>;
}

type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Rollback volontaire d'un `dryRun`, qui transporte le résultat calculé. */
class DryRun extends Error {
  constructor(public readonly result: WriteResult) {
    super('dry run');
  }
}

function toInput(row: LibraryItemRow): LibraryItemInput {
  return {
    id: row.id,
    level: row.level as LibraryItemInput['level'],
    theme: row.theme as LibraryItemInput['theme'],
    accent: row.accent,
    title: row.title,
    situation: row.situation,
    text: row.text,
    translation: row.translation,
    ...(row.keyPhrase ? { keyPhrase: row.keyPhrase } : {}),
    publishedAt: row.publishedAt,
  };
}

function toSnapshot(row: LibraryItemRow): ItemSnapshot {
  return { ...toInput(row), status: row.status, position: row.position };
}

const LANGUAGE = /^[a-z]{2}$/;
function checkLanguage(language: string) {
  if (!LANGUAGE.test(language))
    throw new LibraryValidationError('langue', [
      `language: « ${language} » n'est pas un code à deux lettres`,
    ]);
}

/** Valide un texte seul, et son préfixe de langue. */
function parseItem(language: string, raw: unknown): LibraryItemInput {
  const parsed = libraryItemSchema.safeParse(raw);
  const name = (raw as { id?: unknown } | null)?.id;
  if (!parsed.success)
    throw new LibraryValidationError(
      typeof name === 'string' ? name : 'texte',
      parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
    );
  if (!parsed.data.id.startsWith(`${language}-`))
    throw new LibraryValidationError(parsed.data.id, [`id: doit commencer par « ${language}- »`]);
  return parsed.data;
}

/**
 * Bibliothèque adossée à Postgres : lecture pour `GET /library` (avec cache et repli si la base
 * ne répond plus), écriture validée et historisée pour l'édition sans redéploiement.
 *
 * Invariants : chaque écriture incrémente la version de la langue (donc l'ETag) ; le catalogue
 * publié qui en résulte est revalidé en entier dans la transaction — une écriture qui le
 * rendrait invalide est annulée, rien n'est enregistré.
 */
export function createDbLibrary(
  db: Db,
  opts: { log?: (line: string) => void } = {},
): LibrarySource & LibraryAdmin {
  const cache = new Map<string, LibraryCatalog>();

  /** Incrémente la version de la langue ; verrouille sa ligne jusqu'à la fin de la transaction. */
  async function bump(tx: Tx, language: string): Promise<number> {
    const [row] = await tx
      .insert(libraryCatalogs)
      .values({ language, version: 1 })
      .onConflictDoUpdate({
        target: libraryCatalogs.language,
        set: { version: sql`${libraryCatalogs.version} + 1`, updatedAt: sql`now()` },
      })
      .returning({ version: libraryCatalogs.version });
    return row!.version;
  }

  async function orderedIds(tx: Tx, language: string): Promise<string[]> {
    const rows = await tx
      .select({ id: libraryItems.id })
      .from(libraryItems)
      .where(eq(libraryItems.language, language))
      .orderBy(asc(libraryItems.position), asc(libraryItems.id));
    return rows.map((r) => r.id);
  }

  /** Réécrit les positions 0…n-1 dans l'ordre donné (seules les lignes qui changent). */
  async function applyOrder(tx: Tx, language: string, ids: string[]) {
    const current = await tx
      .select({ id: libraryItems.id, position: libraryItems.position })
      .from(libraryItems)
      .where(eq(libraryItems.language, language));
    const was = new Map(current.map((r) => [r.id, r.position]));
    for (const [position, id] of ids.entries()) {
      if (was.get(id) !== position)
        await tx.update(libraryItems).set({ position }).where(eq(libraryItems.id, id));
    }
  }

  /** Le catalogue publié, tel qu'il serait servi, doit rester valide. */
  async function checkCatalog(tx: Tx, language: string, version: number) {
    const rows = await tx
      .select()
      .from(libraryItems)
      .where(and(eq(libraryItems.language, language), eq(libraryItems.status, 'published')))
      .orderBy(asc(libraryItems.position), asc(libraryItems.id));
    if (!rows.length) return;
    const parsed = libraryFileSchema.safeParse({ language, version, items: rows.map(toInput) });
    if (!parsed.success)
      throw new LibraryValidationError(
        `catalogue ${language}`,
        parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
      );
  }

  /**
   * Cœur de toute écriture : amène le texte `id` à l'état `next` (`null` = supprimé), garde la
   * révision, remet l'ordre d'aplomb, revalide le catalogue publié.
   */
  async function writeItem(
    tx: Tx,
    language: string,
    id: string,
    next: ItemSnapshot | null,
    actor: string,
    place?: number,
  ): Promise<Omit<WriteResult, 'dryRun'>> {
    const version = await bump(tx, language);
    const [row] = await tx.select().from(libraryItems).where(eq(libraryItems.id, id)).for('update');
    if (row && row.language !== language)
      throw new LibraryValidationError(id, [`id: déjà utilisé par la langue ${row.language}`]);
    const before = row ? toSnapshot(row) : null;
    if (!before && !next) throw new NotFoundError(`Texte introuvable : ${id}`);

    if (next) {
      const values = {
        id,
        language,
        position: next.position,
        status: next.status,
        level: next.level,
        theme: next.theme,
        accent: next.accent,
        title: next.title,
        situation: next.situation,
        text: next.text,
        translation: next.translation,
        keyPhrase: next.keyPhrase ?? null,
        publishedAt: next.publishedAt,
        updatedAt: new Date(),
      };
      await tx
        .insert(libraryItems)
        .values(values)
        .onConflictDoUpdate({ target: libraryItems.id, set: values });
    } else {
      await tx.delete(libraryItems).where(eq(libraryItems.id, id));
    }

    // Ordre : le texte va à `place` s'il est demandé, sinon garde sa place (ou va en fin).
    const ids = (await orderedIds(tx, language)).filter((x) => x !== id);
    if (next) {
      const at = place ?? (before ? before.position : ids.length);
      ids.splice(Math.max(0, Math.min(at, ids.length)), 0, id);
    }
    await applyOrder(tx, language, ids);
    const [after] = next
      ? await tx.select().from(libraryItems).where(eq(libraryItems.id, id))
      : [undefined];
    const afterSnap = after ? toSnapshot(after) : null;

    const action: RevisionAction = !before ? 'create' : !next ? 'delete' : 'update';
    await tx.insert(libraryRevisions).values({
      itemId: id,
      language,
      action,
      before,
      after: afterSnap,
      actor,
    });
    await checkCatalog(tx, language, version);
    return { action, version, item: afterSnap };
  }

  /** Exécute `fn` dans une transaction ; `dryRun` l'annule après validation complète. */
  async function run(
    dryRun: boolean | undefined,
    fn: (tx: Tx) => Promise<Omit<WriteResult, 'dryRun'>>,
  ): Promise<WriteResult> {
    try {
      return await db.transaction(async (tx) => {
        const result = await fn(tx);
        if (dryRun) throw new DryRun({ ...result, dryRun: true });
        return { ...result, dryRun: false };
      });
    } catch (e) {
      if (e instanceof DryRun) return e.result;
      throw e;
    }
  }

  async function currentVersion(language: string): Promise<number | undefined> {
    const [row] = await db
      .select({ version: libraryCatalogs.version })
      .from(libraryCatalogs)
      .where(eq(libraryCatalogs.language, language));
    return row?.version;
  }

  const source: LibrarySource = {
    async get(language) {
      try {
        const version = await currentVersion(language);
        if (version === undefined) {
          cache.delete(language);
          return undefined;
        }
        const hit = cache.get(language);
        if (hit?.version === version) return hit;
        const rows = await db
          .select()
          .from(libraryItems)
          .where(and(eq(libraryItems.language, language), eq(libraryItems.status, 'published')))
          .orderBy(asc(libraryItems.position), asc(libraryItems.id));
        if (!rows.length) {
          cache.delete(language);
          return undefined;
        }
        const catalog = buildCatalog(language, version, rows.map(toInput));
        cache.set(language, catalog);
        return catalog;
      } catch (e) {
        // Base injoignable : on sert le dernier catalogue connu plutôt qu'une erreur.
        const stale = cache.get(language);
        opts.log?.(
          `bibliothèque : lecture impossible (${(e as Error).message}), ${stale ? `version ${stale.version} servie depuis le cache` : 'aucun cache'}`,
        );
        if (stale) return stale;
        throw e;
      }
    },

    async all() {
      const langs = await db.select({ language: libraryCatalogs.language }).from(libraryCatalogs);
      const out: LibraryCatalog[] = [];
      for (const { language } of langs) {
        const c = await source.get(language);
        if (c) out.push(c);
      }
      return out;
    },
  };

  return {
    ...source,

    async languages() {
      const rows = await db
        .select({
          language: libraryCatalogs.language,
          version: libraryCatalogs.version,
          items: sql<number>`count(${libraryItems.id})::int`,
          published: sql<number>`count(${libraryItems.id}) filter (where ${libraryItems.status} = 'published')::int`,
        })
        .from(libraryCatalogs)
        .leftJoin(libraryItems, eq(libraryItems.language, libraryCatalogs.language))
        .groupBy(libraryCatalogs.language, libraryCatalogs.version)
        .orderBy(asc(libraryCatalogs.language));
      return rows;
    },

    async list(language) {
      checkLanguage(language);
      const rows = await db
        .select()
        .from(libraryItems)
        .where(eq(libraryItems.language, language))
        .orderBy(asc(libraryItems.position), asc(libraryItems.id));
      return {
        version: (await currentVersion(language)) ?? 0,
        items: rows.map((r) => ({ ...toSnapshot(r), updatedAt: r.updatedAt.toISOString() })),
      };
    },

    async upsert(language, raw, o = {}) {
      checkLanguage(language);
      const item = parseItem(language, raw);
      return run(o.dryRun, async (tx) => {
        const [row] = await tx.select().from(libraryItems).where(eq(libraryItems.id, item.id));
        const next: ItemSnapshot = {
          ...item,
          status: o.status ?? row?.status ?? 'published',
          position: row?.position ?? 0,
        };
        return writeItem(tx, language, item.id, next, o.actor ?? 'admin', o.position);
      });
    },

    async remove(language, id, o = {}) {
      checkLanguage(language);
      return run(o.dryRun, (tx) => writeItem(tx, language, id, null, o.actor ?? 'admin'));
    },

    async reorder(language, ids) {
      checkLanguage(language);
      if (new Set(ids).size !== ids.length)
        throw new LibraryValidationError('ordre', ['ids: un texte apparaît deux fois']);
      return db.transaction(async (tx) => {
        const version = await bump(tx, language);
        const all = await orderedIds(tx, language);
        const unknown = ids.filter((id) => !all.includes(id));
        if (unknown.length)
          throw new LibraryValidationError('ordre', [`ids: inconnus — ${unknown.join(', ')}`]);
        // Les textes absents de la liste gardent leur ordre relatif, après ceux listés.
        await applyOrder(tx, language, [...ids, ...all.filter((id) => !ids.includes(id))]);
        await checkCatalog(tx, language, version);
        return { version };
      });
    },

    async revisions(language, o = {}) {
      checkLanguage(language);
      const rows = await db
        .select()
        .from(libraryRevisions)
        .where(
          o.itemId
            ? and(eq(libraryRevisions.language, language), eq(libraryRevisions.itemId, o.itemId))
            : eq(libraryRevisions.language, language),
        )
        .orderBy(desc(libraryRevisions.id))
        .limit(Math.min(o.limit ?? 50, 500));
      return rows.map((r) => ({
        id: r.id,
        itemId: r.itemId,
        language: r.language,
        action: r.action,
        before: (r.before as ItemSnapshot | null) ?? null,
        after: (r.after as ItemSnapshot | null) ?? null,
        actor: r.actor,
        createdAt: r.createdAt.toISOString(),
      }));
    },

    async revert(revisionId) {
      const [rev] = await db
        .select()
        .from(libraryRevisions)
        .where(eq(libraryRevisions.id, revisionId));
      if (!rev) throw new NotFoundError(`Révision introuvable : ${revisionId}`);
      const before = (rev.before as ItemSnapshot | null) ?? null;
      return run(false, async (tx) => {
        if (!before) {
          // Annuler une création : le texte disparaît (s'il existe encore).
          const [still] = await tx
            .select()
            .from(libraryItems)
            .where(eq(libraryItems.id, rev.itemId));
          if (!still) throw new NotFoundError(`Texte déjà supprimé : ${rev.itemId}`);
          return writeItem(tx, rev.language, rev.itemId, null, 'revert');
        }
        const item = parseItem(rev.language, before);
        return writeItem(
          tx,
          rev.language,
          rev.itemId,
          { ...item, status: before.status, position: before.position },
          'revert',
          before.position,
        );
      });
    },

    async export(language) {
      checkLanguage(language);
      const catalog = await source.get(language);
      if (!catalog) return undefined;
      return {
        language,
        version: catalog.version,
        items: catalog.items.map(({ seconds: _seconds, ...item }) => item),
      };
    },
  };
}

/**
 * Semence : importe chaque catalogue de fichier dont la langue n'existe pas encore en base.
 * Idempotent — une langue déjà présente n'est jamais écrasée par les fichiers.
 */
export async function seedLibrary(db: Db, catalogs: LibraryCatalog[]): Promise<string[]> {
  const seeded: string[] = [];
  for (const catalog of catalogs) {
    const done = await db.transaction(async (tx) => {
      const [exists] = await tx
        .select({ language: libraryCatalogs.language })
        .from(libraryCatalogs)
        .where(eq(libraryCatalogs.language, catalog.language));
      if (exists) return false;
      await tx
        .insert(libraryCatalogs)
        .values({ language: catalog.language, version: catalog.version });
      for (const [position, { seconds: _seconds, ...item }] of catalog.items.entries()) {
        const row = {
          ...item,
          language: catalog.language,
          position,
          status: 'published' as const,
          keyPhrase: item.keyPhrase ?? null,
        };
        await tx.insert(libraryItems).values(row);
        await tx.insert(libraryRevisions).values({
          itemId: item.id,
          language: catalog.language,
          action: 'create',
          before: null,
          after: { ...item, status: 'published', position },
          actor: 'seed',
        });
      }
      return true;
    });
    if (done) seeded.push(catalog.language);
  }
  return seeded;
}
