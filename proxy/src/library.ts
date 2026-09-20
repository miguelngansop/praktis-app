import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';

import type { BlobStore } from './blobStore.js';
import { stableHash } from './hash.js';
import { estimateSeconds, languageName } from './prompts/index.js';
import { ttsCacheKey, type TtsService } from './tts.js';

/**
 * Bibliothèque de situations du quotidien (PRD-BIBLIOTHEQUE) : un fichier JSON par langue,
 * versionné dans le dépôt, servi sans authentification ni crédit. Un texte = la personne qui
 * apprend parle, à la première personne, prêt à écouter et à répéter tel quel.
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

export type LibraryItem = z.infer<typeof libraryItemSchema> & { seconds: number };

export interface LibraryCatalog {
  language: string;
  version: number;
  items: LibraryItem[];
  /** Empreinte du contenu servi : `ETag` de la réponse. */
  etag: string;
}

/** Charge et valide un fichier de bibliothèque ; lève avec le détail des problèmes. */
export function parseLibrary(raw: unknown, name = 'bibliothèque'): LibraryCatalog {
  const parsed = libraryFileSchema.safeParse(raw);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new Error(`${name} invalide :\n  ${issues.join('\n  ')}`);
  }
  const { language, version, items } = parsed.data;
  const withSeconds = items.map((i) => ({ ...i, seconds: estimateSeconds(i.text) }));
  return {
    language,
    version,
    items: withSeconds,
    etag: `"${stableHash([version, withSeconds]).slice(0, 32)}"`,
  };
}

/** Lit tous les `<lang>.json` d'un dossier ; un fichier invalide fait échouer le démarrage. */
export function loadLibraries(dir: string): Map<string, LibraryCatalog> {
  const out = new Map<string, LibraryCatalog>();
  let names: string[];
  try {
    names = readdirSync(dir).filter((n) => /^[a-z]{2}\.json$/.test(n));
  } catch {
    return out;
  }
  for (const name of names) {
    const raw = JSON.parse(readFileSync(join(dir, name), 'utf8')) as unknown;
    const catalog = parseLibrary(raw, name);
    if (`${catalog.language}.json` !== name)
      throw new Error(`${name} : la langue du fichier est ${catalog.language}`);
    out.set(catalog.language, catalog);
  }
  return out;
}

/** Entrée TTS telle que l'app la construit pour un texte de la bibliothèque (voix femme / homme). */
export function libraryTtsInput(item: LibraryItem, voice: 'female' | 'male', language: string) {
  return { text: item.text, language: languageName(language), accent: item.accent, voice };
}

/**
 * Pré-synthétise et épingle l'audio de chaque texte pour les deux voix, en séquence, sans
 * bloquer le démarrage : l'écoute depuis l'app est alors servie du cache, sans crédit (L-04).
 */
export async function warmLibraryAudio(opts: {
  libraries: Map<string, LibraryCatalog>;
  tts: TtsService;
  store: BlobStore;
  log?: (line: string) => void;
}): Promise<{ synthesized: number; pinned: number }> {
  let synthesized = 0;
  let pinned = 0;
  for (const catalog of opts.libraries.values()) {
    for (const item of catalog.items) {
      for (const voice of ['female', 'male'] as const) {
        const input = libraryTtsInput(item, voice, catalog.language);
        const key = ttsCacheKey(input);
        if (!opts.store.get(key)) {
          try {
            const bytes = new Uint8Array(await opts.tts.synthesize(input));
            opts.store.put(key, bytes);
            synthesized += 1;
          } catch (e) {
            opts.log?.(`bibliothèque : voix ${voice} de ${item.id} impossible (${(e as Error).message})`);
            continue;
          }
        }
        opts.store.pin(key);
        pinned += 1;
      }
    }
  }
  opts.log?.(`bibliothèque : ${pinned} audios épinglés, ${synthesized} synthétisés`);
  return { synthesized, pinned };
}
