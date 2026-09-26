import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

import type { BlobStore } from './blobStore.js';
import { stableHash } from './hash.js';
import { estimateSeconds, languageName } from './prompts/index.js';
import { ttsCacheKey, type TtsService } from './tts.js';

/**
 * Bibliothèque de situations du quotidien (PRD-BIBLIOTHEQUE), servie sans authentification ni
 * crédit. Un texte = la personne qui apprend parle, à la première personne, prêt à écouter et à
 * répéter tel quel.
 *
 * Deux sources : Postgres en production (édition sans redéploiement, voir db/library.ts), les
 * fichiers `content/library/<lang>.json` sinon — ils servent aussi de semence à la base.
 * Les règles de contenu ci-dessous s'appliquent aux deux, à chaque écriture.
 */

export const LIBRARY_LEVELS = ['A1', 'A2', 'B1', 'B2'] as const;
export const LIBRARY_THEMES = [
  'meet',
  'work',
  'out',
  'phone',
  'travel',
  'health',
  'home',
  'studies',
] as const;

/** Bornes de durée à voix haute par niveau (secondes), estimées à 2,5 mots/s. */
const SECONDS_BY_LEVEL: Record<(typeof LIBRARY_LEVELS)[number], [number, number]> = {
  A1: [10, 22],
  A2: [12, 24],
  B1: [18, 32],
  B2: [26, 42],
};

/** Un trou à remplir : crochets, « X » isolé, points de suspension. */
const HOLE = /[[\]]|(?:^|\s)X(?:\s|$)|\.\.\.|…/;

export const libraryItemSchema = z
  .object({
    id: z.string().regex(/^[a-z]{2}-[a-z0-9-]{3,60}$/),
    level: z.enum(LIBRARY_LEVELS),
    theme: z.enum(LIBRARY_THEMES),
    accent: z.string().min(2).max(20),
    title: z.string().trim().min(3).max(40),
    situation: z.string().trim().min(10).max(200),
    text: z.string().trim().min(20).max(1200),
    translation: z.string().trim().min(20).max(1600),
    keyPhrase: z.string().trim().min(2).max(60).optional(),
    publishedAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  })
  .superRefine((item, ctx) => {
    if (HOLE.test(item.text))
      ctx.addIssue({ code: 'custom', path: ['text'], message: 'trou à remplir' });
    if (item.keyPhrase && !item.text.includes(item.keyPhrase))
      ctx.addIssue({ code: 'custom', path: ['keyPhrase'], message: 'absente du texte' });
    const seconds = estimateSeconds(item.text);
    const [min, max] = SECONDS_BY_LEVEL[item.level];
    if (seconds < min || seconds > max)
      ctx.addIssue({
        code: 'custom',
        path: ['text'],
        message: `${seconds} s hors des bornes ${item.level} (${min}–${max} s)`,
      });
  });

export const libraryFileSchema = z
  .object({
    language: z.string().regex(/^[a-z]{2}$/),
    version: z.number().int().min(1),
    items: z.array(libraryItemSchema).min(1),
  })
  .superRefine((file, ctx) => {
    const seen = new Set<string>();
    file.items.forEach((item, i) => {
      if (!item.id.startsWith(`${file.language}-`))
        ctx.addIssue({ code: 'custom', path: ['items', i, 'id'], message: 'préfixe langue' });
      if (seen.has(item.id))
        ctx.addIssue({ code: 'custom', path: ['items', i, 'id'], message: 'doublon' });
      seen.add(item.id);
    });
  });

export type LibraryItemInput = z.infer<typeof libraryItemSchema>;
export type LibraryItem = LibraryItemInput & { seconds: number };

export interface LibraryCatalog {
  language: string;
  version: number;
  items: LibraryItem[];
  /** Empreinte du contenu servi : `ETag` de la réponse. */
  etag: string;
}

/** Erreur de contenu : la liste des problèmes, un par ligne (`chemin: message`). */
export class LibraryValidationError extends Error {
  constructor(
    name: string,
    public readonly issues: string[],
  ) {
    super(`${name} invalide :\n  ${issues.join('\n  ')}`);
  }
}

/** Catalogue servi à partir de textes déjà validés : durée estimée et empreinte. */
export function buildCatalog(
  language: string,
  version: number,
  items: LibraryItemInput[],
): LibraryCatalog {
  const withSeconds = items.map((i) => ({ ...i, seconds: estimateSeconds(i.text) }));
  return {
    language,
    version,
    items: withSeconds,
    etag: `"${stableHash([version, withSeconds]).slice(0, 32)}"`,
  };
}

/** Charge et valide un fichier de bibliothèque ; lève avec le détail des problèmes. */
export function parseLibrary(raw: unknown, name = 'bibliothèque'): LibraryCatalog {
  const parsed = libraryFileSchema.safeParse(raw);
  if (!parsed.success)
    throw new LibraryValidationError(
      name,
      parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
    );
  const { language, version, items } = parsed.data;
  return buildCatalog(language, version, items);
}

/**
 * D'où viennent les catalogues servis par `GET /library` : fichiers du dépôt (développement,
 * tests) ou Postgres (production). `undefined` = pas de bibliothèque pour cette langue.
 */
export interface LibrarySource {
  get(language: string): Promise<LibraryCatalog | undefined>;
  all(): Promise<LibraryCatalog[]>;
}

/** Catalogues figés en mémoire (lus depuis les fichiers au démarrage). */
export function createStaticLibrary(catalogs: Map<string, LibraryCatalog>): LibrarySource {
  return {
    get: async (language) => catalogs.get(language),
    all: async () => [...catalogs.values()],
  };
}

/**
 * Lit tous les `<lang>.json` d'un dossier.
 *
 * Par défaut, un fichier invalide lève : c'est ce qu'on veut quand ces fichiers sont ce qui est
 * servi (développement sans base, tests). Avec `onError`, le fichier fautif est signalé puis
 * ignoré — en production, ils ne sont plus qu'une semence, et un fichier cassé ne doit pas
 * empêcher le proxy de démarrer. Dans les deux cas, un catalogue invalide n'est jamais servi.
 */
export function loadLibraries(
  dir: string,
  opts: { onError?: (name: string, error: Error) => void } = {},
): Map<string, LibraryCatalog> {
  const out = new Map<string, LibraryCatalog>();
  let names: string[];
  try {
    names = readdirSync(dir).filter((n) => /^[a-z]{2}\.json$/.test(n));
  } catch {
    return out;
  }
  for (const name of names) {
    try {
      const raw = JSON.parse(readFileSync(join(dir, name), 'utf8')) as unknown;
      const catalog = parseLibrary(raw, name);
      if (`${catalog.language}.json` !== name)
        throw new Error(`${name} : la langue du fichier est ${catalog.language}`);
      out.set(catalog.language, catalog);
    } catch (e) {
      if (!opts.onError) throw e;
      opts.onError(name, e as Error);
    }
  }
  return out;
}

/** Entrée TTS telle que l'app la construit pour un texte de la bibliothèque (voix femme / homme). */
export function libraryTtsInput(
  item: Pick<LibraryItemInput, 'text' | 'accent'>,
  voice: LibraryVoice,
  language: string,
) {
  return { text: item.text, language: languageName(language), accent: item.accent, voice };
}

export const LIBRARY_VOICES = ['female', 'male'] as const;
export type LibraryVoice = (typeof LIBRARY_VOICES)[number];
export type AudioStatus = 'cached' | 'synthesized' | 'failed';

/**
 * Voix d'un texte : synthétisées si absentes du cache, puis épinglées (jamais évincées). Une voix
 * en échec n'empêche pas l'autre ; le texte reste servi, l'app synthétisera à la demande.
 */
export async function warmItemAudio(opts: {
  item: Pick<LibraryItemInput, 'id' | 'text' | 'accent'>;
  language: string;
  tts: TtsService;
  store: BlobStore;
  log?: (line: string) => void;
}): Promise<Record<LibraryVoice, AudioStatus>> {
  const out = {} as Record<LibraryVoice, AudioStatus>;
  for (const voice of LIBRARY_VOICES) {
    const key = ttsCacheKey(libraryTtsInput(opts.item, voice, opts.language));
    if (opts.store.get(key)) {
      out[voice] = 'cached';
    } else {
      try {
        const input = libraryTtsInput(opts.item, voice, opts.language);
        opts.store.put(key, new Uint8Array(await opts.tts.synthesize(input)));
        out[voice] = 'synthesized';
      } catch (e) {
        opts.log?.(
          `bibliothèque : voix ${voice} de ${opts.item.id} impossible (${(e as Error).message})`,
        );
        out[voice] = 'failed';
        continue;
      }
    }
    opts.store.pin(key);
  }
  return out;
}

/**
 * Pré-synthétise et épingle l'audio de chaque texte pour les deux voix, en séquence, sans
 * bloquer le démarrage : l'écoute depuis l'app est alors servie du cache, sans crédit (L-04).
 */
export async function warmLibraryAudio(opts: {
  catalogs: LibraryCatalog[];
  tts: TtsService;
  store: BlobStore;
  log?: (line: string) => void;
}): Promise<{ synthesized: number; pinned: number }> {
  let synthesized = 0;
  let pinned = 0;
  for (const catalog of opts.catalogs) {
    for (const item of catalog.items) {
      const r = await warmItemAudio({ ...opts, item, language: catalog.language });
      for (const status of Object.values(r)) {
        if (status === 'synthesized') synthesized += 1;
        if (status !== 'failed') pinned += 1;
      }
    }
  }
  opts.log?.(`bibliothèque : ${pinned} audios épinglés, ${synthesized} synthétisés`);
  return { synthesized, pinned };
}
