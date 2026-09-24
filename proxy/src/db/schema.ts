/**
 * Schéma Postgres du proxy. Source de vérité pour drizzle-kit ; les migrations générées vivent
 * dans ../../drizzle et sont appliquées au démarrage.
 *
 * Deux usages : la bibliothèque (éditée sans redéploiement, chaque écriture validée et
 * historisée) et les compteurs de crédits. Les audios restent sur le volume (BlobStore).
 */
import { index, integer, jsonb, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const ITEM_STATUSES = ['draft', 'published'] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export const REVISION_ACTIONS = ['create', 'update', 'delete'] as const;
export type RevisionAction = (typeof REVISION_ACTIONS)[number];

const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();

/** Un texte de la bibliothèque. Seuls les `published` sont servis aux apps. */
export const libraryItems = pgTable(
  'library_items',
  {
    id: text('id').primaryKey(),
    language: text('language').notNull(),
    /** Ordre éditorial dans le catalogue de la langue. */
    position: integer('position').notNull(),
    status: text('status', { enum: ITEM_STATUSES }).notNull().default('published'),
    level: text('level').notNull(),
    theme: text('theme').notNull(),
    accent: text('accent').notNull(),
    title: text('title').notNull(),
    situation: text('situation').notNull(),
    text: text('text').notNull(),
    translation: text('translation').notNull(),
    keyPhrase: text('key_phrase'),
    /** Date de publication « AAAA-MM-JJ » (pastille « Nouveau » dans l'app). */
    publishedAt: text('published_at').notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [index('idx_library_items_language_position').on(t.language, t.position)],
);

/**
 * Version du catalogue par langue : incrémentée à chaque écriture, elle change l'ETag servi,
 * et c'est la seule ligne lue à chaque `GET /library` pour savoir si le cache est à jour.
 */
export const libraryCatalogs = pgTable('library_catalogs', {
  language: text('language').primaryKey(),
  version: integer('version').notNull(),
  updatedAt: updatedAt(),
});

/** Historique : chaque écriture garde l'état d'avant et d'après (annulation possible). */
export const libraryRevisions = pgTable(
  'library_revisions',
  {
    id: serial('id').primaryKey(),
    itemId: text('item_id').notNull(),
    language: text('language').notNull(),
    action: text('action', { enum: REVISION_ACTIONS }).notNull(),
    before: jsonb('before'),
    after: jsonb('after'),
    /** Qui a écrit : `seed`, `admin`, `revert`. */
    actor: text('actor').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_library_revisions_item').on(t.itemId, t.createdAt)],
);

/** Compteurs de crédits (clé → crédits consommés), mêmes clés que le UsageStore. */
export const usageCounters = pgTable('usage_counters', {
  key: text('key').primaryKey(),
  value: integer('value').notNull(),
  updatedAt: updatedAt(),
});

export type LibraryItemRow = typeof libraryItems.$inferSelect;
export type NewLibraryItemRow = typeof libraryItems.$inferInsert;
export type LibraryRevisionRow = typeof libraryRevisions.$inferSelect;
