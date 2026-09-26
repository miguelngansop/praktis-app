import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';

import { BRIEF, LEVELS, RULES_SHORT, THEMES } from './brief.js';
import {
  AdminError,
  type AdminClient,
  type Item,
  type Status,
  type WriteResult,
} from './client.js';

const WORDS_PER_SECOND = 2.5;
const DEFAULT_ACCENT: Record<string, string> = {
  en: 'en-US',
  fr: 'fr-FR',
  es: 'es-ES',
  de: 'de-DE',
};

const seconds = (text: string) =>
  Math.max(5, Math.round(text.trim().split(/\s+/).filter(Boolean).length / WORDS_PER_SECOND));

/** La langue est le préfixe de l'identifiant : « en-out-coffee » → « en ». */
function languageOf(id: string): string {
  const m = /^([a-z]{2})-/.exec(id);
  if (!m)
    throw new AdminError(422, 'Identifiant invalide', [
      `id: « ${id} » doit commencer par un code langue, ex. en-`,
    ]);
  return m[1]!;
}

const text = (s: string): CallToolResult => ({ content: [{ type: 'text', text: s }] });
const json = (v: unknown) => JSON.stringify(v, null, 2);

/** Erreur du proxy → résultat lisible par Claude, avec chaque problème sur sa ligne. */
function failure(e: unknown): CallToolResult {
  if (e instanceof AdminError) {
    const issues = e.issues.length ? `\n${e.issues.map((i) => `- ${i}`).join('\n')}` : '';
    return { isError: true, content: [{ type: 'text', text: `${e.message}${issues}` }] };
  }
  return { isError: true, content: [{ type: 'text', text: `Erreur : ${(e as Error).message}` }] };
}

const itemInput = z.object({
  id: z
    .string()
    .describe(
      '« <langue>-<thème>-<mots-clés> », minuscules et tirets, stable. Ex. en-out-order-coffee',
    ),
  level: z.enum(LEVELS),
  theme: z.enum(THEMES),
  accent: z.string().optional().describe('Locale de la voix ; défaut selon la langue (en → en-US)'),
  title: z.string().describe('Français, 3–40 caractères'),
  situation: z.string().describe('Français, une phrase : où, avec qui, pourquoi (« Tu … »)'),
  text: z.string().describe('Langue cible, première personne, complet, sans trou'),
  translation: z.string().describe('Traduction française du texte'),
  keyPhrase: z.string().optional().describe('Sous-chaîne exacte du texte'),
  publishedAt: z
    .string()
    .optional()
    .describe('AAAA-MM-JJ ; vide = date du jour (nouveau texte) ou date existante (modification)'),
});
type ItemInput = z.infer<typeof itemInput>;

function summary(r: WriteResult): string {
  const verb = { create: 'créé', update: 'mis à jour', delete: 'supprimé' }[r.action];
  const head = r.dryRun
    ? `Vérification OK — serait ${verb} (catalogue v${r.version} après écriture). Rien n'a été enregistré.`
    : `Texte ${verb} — catalogue v${r.version}.`;
  const item = r.item
    ? `\n${r.item.id} · ${r.item.status === 'draft' ? 'brouillon (non servi aux apps)' : 'publié'} · position ${r.item.position} · ≈ ${seconds(r.item.text)} s`
    : '';
  const audio = r.audio
    ? `\nVoix : femme ${r.audio.female}, homme ${r.audio.male}${Object.values(r.audio).includes('failed') ? ' (l’app synthétisera à la demande)' : ''}`
    : '';
  return head + item + audio;
}

/**
 * Les outils de la bibliothèque. `getClient` est appelé à chaque appel : une configuration
 * manquante devient une erreur lisible dans Claude, pas un serveur qui refuse de démarrer.
 */
export function createHandlers(getClient: () => AdminClient, today = () => localDate(new Date())) {
  /** Complète un texte : accent par défaut, date conservée ou du jour, brouillon si nouveau. */
  async function prepare(input: ItemInput, status: Status | undefined) {
    const language = languageOf(input.id);
    const client = getClient();
    const existing = (await client.list(language)).items.find((i) => i.id === input.id);
    const item: Item = {
      ...input,
      accent:
        input.accent ??
        existing?.accent ??
        DEFAULT_ACCENT[language] ??
        `${language}-${language.toUpperCase()}`,
      publishedAt: input.publishedAt ?? existing?.publishedAt ?? today(),
    };
    return {
      client,
      language,
      item,
      status: status ?? (existing ? undefined : ('draft' as const)),
    };
  }

  return {
    async rules(): Promise<CallToolResult> {
      return text(BRIEF);
    },

    async languages() {
      try {
        const { languages } = await getClient().languages();
        const lines = languages.map(
          (l) =>
            `${l.language} — v${l.version} — ${l.published} publiés, ${l.items - l.published} brouillons`,
        );
        return text(lines.join('\n') || 'Aucune langue en base.');
      } catch (e) {
        return failure(e);
      }
    },

    async list({ language, status }: { language: string; status?: Status }) {
      try {
        const { version, items } = await getClient().list(language);
        const shown = status ? items.filter((i) => i.status === status) : items;
        const published = items.filter((i) => i.status === 'published').length;
        const lines = shown.map(
          (i) =>
            `${String(i.position).padStart(2)}. ${i.status === 'draft' ? '[brouillon] ' : ''}${i.id} · ${i.level} · ${i.theme} · « ${i.title} » · ≈ ${seconds(i.text)} s · ${i.publishedAt}`,
        );
        return text(
          `Catalogue ${language} — v${version} — ${published} publiés, ${items.length - published} brouillons\n${lines.join('\n') || '(vide)'}`,
        );
      } catch (e) {
        return failure(e);
      }
    },

    async get({ id }: { id: string }) {
      try {
        const item = (await getClient().list(languageOf(id))).items.find((i) => i.id === id);
        if (!item) return failure(new AdminError(404, `Texte introuvable : ${id}`));
        return text(json({ ...item, seconds: seconds(item.text) }));
      } catch (e) {
        return failure(e);
      }
    },

    async check({
      item,
      status,
      position,
    }: {
      item: ItemInput;
      status?: Status;
      position?: number;
    }) {
      try {
        const p = await prepare(item, status);
        return text(
          summary(
            await p.client.save(p.language, p.item, { status: p.status, position, dryRun: true }),
          ),
        );
      } catch (e) {
        return failure(e);
      }
    },

    async save({
      item,
      status,
      position,
    }: {
      item: ItemInput;
      status?: Status;
      position?: number;
    }) {
      try {
        const p = await prepare(item, status);
        return text(
          summary(await p.client.save(p.language, p.item, { status: p.status, position })),
        );
      } catch (e) {
        return failure(e);
      }
    },

    async remove({ id }: { id: string }) {
      try {
        return text(summary(await getClient().remove(languageOf(id), id)));
      } catch (e) {
        return failure(e);
      }
    },

    async reorder({ language, ids }: { language: string; ids: string[] }) {
      try {
        const r = await getClient().reorder(language, ids);
        return text(`Ordre enregistré — catalogue v${r.version}.`);
      } catch (e) {
        return failure(e);
      }
    },

    async history({ language, id, limit }: { language: string; id?: string; limit?: number }) {
      try {
        const revs = await getClient().revisions(language, { itemId: id, limit: limit ?? 20 });
        const lines = revs.map((r) => {
          const title = (r.after ?? r.before)?.title ?? '';
          return `#${r.id} · ${r.createdAt.slice(0, 16).replace('T', ' ')} · ${r.actor} · ${r.action} · ${r.itemId} « ${title} »`;
        });
        return text(lines.join('\n') || 'Aucune révision.');
      } catch (e) {
        return failure(e);
      }
    },

    async revert({ revisionId }: { revisionId: number }) {
      try {
        return text(summary(await getClient().revert(revisionId)));
      } catch (e) {
        return failure(e);
      }
    },

    async export({ language }: { language: string }) {
      try {
        const file = await getClient().export(language);
        return text(
          `Catalogue publié ${language} v${file.version} (${file.items.length} textes), au format de proxy/content/library/${language}.json :\n\n${json(file)}`,
        );
      } catch (e) {
        return failure(e);
      }
    },
  };
}

function localDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const language = z
  .string()
  .regex(/^[a-z]{2}$/)
  .default('en')
  .describe('Code langue, ex. en');
const status = z.enum(['draft', 'published']);

export function registerLibraryTools(server: McpServer, getClient: () => AdminClient) {
  const h = createHandlers(getClient);
  const readOnly = { readOnlyHint: true, openWorldHint: true } as const;

  server.registerTool(
    'library_rules',
    {
      title: 'Règles éditoriales',
      description:
        'Les règles pour écrire un texte de la bibliothèque (niveaux, durées, champs). À lire avant d’écrire.',
      annotations: { readOnlyHint: true },
    },
    () => h.rules(),
  );

  server.registerTool(
    'library_languages',
    {
      title: 'Langues de la bibliothèque',
      description:
        'Les langues présentes en production, avec leur version et leur nombre de textes.',
      annotations: readOnly,
    },
    () => h.languages(),
  );

  server.registerTool(
    'library_list',
    {
      title: 'Lister la bibliothèque',
      description:
        'Les textes d’une langue en production, dans l’ordre éditorial, brouillons compris.',
      inputSchema: { language, status: status.optional().describe('Filtrer par statut') },
      annotations: readOnly,
    },
    (a) => h.list(a),
  );

  server.registerTool(
    'library_get',
    {
      title: 'Lire un texte',
      description: 'Un texte complet (texte, traduction, expression clé, statut, position).',
      inputSchema: { id: z.string() },
      annotations: readOnly,
    },
    (a) => h.get(a),
  );

  server.registerTool(
    'library_check',
    {
      title: 'Vérifier un texte',
      description: `Valide un texte auprès du proxy sans rien enregistrer : renvoie les problèmes précis ou « OK ». ${RULES_SHORT}`,
      inputSchema: {
        item: itemInput,
        status: status.optional(),
        position: z.number().int().min(0).optional(),
      },
      annotations: readOnly,
    },
    (a) => h.check(a),
  );

  server.registerTool(
    'library_save',
    {
      title: 'Enregistrer un texte',
      description: `Crée ou met à jour un texte en production (même id = mise à jour). Un NOUVEAU texte est enregistré en brouillon, invisible des apps, sauf status "published". Un texte publié reçoit ses deux voix, prêtes et gratuites pour les utilisateurs. ${RULES_SHORT}`,
      inputSchema: {
        item: itemInput,
        status: status
          .optional()
          .describe('Défaut : brouillon pour un nouveau texte, inchangé sinon'),
        position: z
          .number()
          .int()
          .min(0)
          .optional()
          .describe('0 = en tête ; défaut : inchangée ou en fin'),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    (a) => h.save(a),
  );

  server.registerTool(
    'library_remove',
    {
      title: 'Retirer un texte',
      description:
        'Retire un texte du catalogue de production. Les entraînements déjà créés depuis ce texte ne sont pas touchés. Annulable avec library_revert.',
      inputSchema: { id: z.string() },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    },
    (a) => h.remove(a),
  );

  server.registerTool(
    'library_reorder',
    {
      title: 'Réordonner',
      description:
        'Place les textes listés en tête, dans cet ordre ; les autres suivent dans leur ordre actuel.',
      inputSchema: { language, ids: z.array(z.string()).min(1) },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    (a) => h.reorder(a),
  );

  server.registerTool(
    'library_history',
    {
      title: 'Historique',
      description:
        'Les dernières révisions (qui, quand, quoi), d’une langue ou d’un texte. Le numéro sert à library_revert.',
      inputSchema: {
        language,
        id: z.string().optional(),
        limit: z.number().int().min(1).max(200).optional(),
      },
      annotations: readOnly,
    },
    (a) => h.history(a),
  );

  server.registerTool(
    'library_revert',
    {
      title: 'Annuler une révision',
      description:
        'Rétablit l’état d’avant une révision : une modification est défaite, une suppression recréée, une création retirée. L’annulation est elle-même historisée.',
      inputSchema: { revisionId: z.number().int() },
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    },
    (a) => h.revert(a),
  );

  server.registerTool(
    'library_export',
    {
      title: 'Exporter',
      description:
        'Le catalogue publié au format du fichier du dépôt (proxy/content/library/<langue>.json), pour le sauvegarder dans git.',
      inputSchema: { language },
      annotations: readOnly,
    },
    (a) => h.export(a),
  );
}
