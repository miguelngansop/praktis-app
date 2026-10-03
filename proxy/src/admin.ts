import { createHash, timingSafeEqual } from 'node:crypto';
import type { Context, Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';

import type { BlobStore } from './blobStore.js';
import { NotFoundError, type LibraryAdmin, type WriteResult } from './db/library.js';
import { ITEM_STATUSES } from './db/schema.js';
import { LibraryValidationError, warmItemAudio } from './library.js';
import type { TtsService } from './tts.js';

/** Un jeton plus court serait devinable : l'édition reste alors désactivée. */
export const ADMIN_TOKEN_MIN_LENGTH = 32;

/**
 * Corps des écritures d'administration : un texte (≈ 3 Ko au plus d'après le schéma) ou la liste
 * des identifiants d'une langue. 256 Ko laisse une large marge sans accepter n'importe quoi.
 */
export const ADMIN_BODY_LIMIT = 256 * 1024;

export interface AdminDeps {
  library: LibraryAdmin;
  /** Secret partagé (`ADMIN_TOKEN`), attendu en `Authorization: Bearer …`. */
  token: string;
  tts: TtsService;
  ttsStore: BlobStore;
  log?: (line: string) => void;
}

const digest = (s: string) => createHash('sha256').update(s).digest();

const upsertOptions = z.object({
  status: z.enum(ITEM_STATUSES).optional(),
  position: z.number().int().min(0).optional(),
});
const orderBody = z.object({ ids: z.array(z.string()).min(1) });

/**
 * Édition de la bibliothèque sans redéploiement : `/admin/library/…`, protégé par `ADMIN_TOKEN`.
 * Chaque écriture est validée (règles de contenu + catalogue entier), historisée, et un texte
 * publié repart avec ses deux voix déjà synthétisées. `?dryRun=1` valide sans rien enregistrer.
 */
export function mountLibraryAdmin(app: Hono, deps: AdminDeps) {
  const expected = digest(deps.token);

  app.use('/admin/*', async (c, next) => {
    const m = /^Bearer (.+)$/.exec(c.req.header('Authorization') ?? '');
    // Comparaison à temps constant, sur des empreintes de même longueur.
    if (!m || !timingSafeEqual(digest(m[1]!), expected))
      return c.json({ error: 'Jeton d’administration invalide' }, 401);
    await next();
  });

  // Après le jeton : un inconnu reçoit 401 sans que son corps soit lu.
  app.use(
    '/admin/*',
    bodyLimit({
      maxSize: ADMIN_BODY_LIMIT,
      onError: (c) => c.json({ error: 'Requête trop volumineuse', code: 'too_large' }, 413),
    }),
  );

  /** Erreurs métier → 404 / 422 avec la liste des problèmes ; le reste → 500. */
  function fail(c: Context, e: unknown) {
    if (e instanceof LibraryValidationError)
      return c.json({ error: 'Contenu invalide', issues: e.issues }, 422);
    if (e instanceof NotFoundError) return c.json({ error: e.message }, 404);
    deps.log?.(`/admin erreur : ${(e as Error).message}`);
    return c.json({ error: 'Erreur interne' }, 500);
  }

  async function readJson(c: Context): Promise<unknown> {
    try {
      return await c.req.json();
    } catch {
      throw new LibraryValidationError('requête', ['corps : JSON invalide']);
    }
  }

  /** Après une écriture réelle d'un texte publié : ses deux voix, prêtes et épinglées. */
  async function withAudio(language: string, r: WriteResult) {
    if (r.dryRun || !r.item || r.item.status !== 'published') return { ...r, audio: null };
    const audio = await warmItemAudio({
      item: r.item,
      language,
      tts: deps.tts,
      store: deps.ttsStore,
      log: deps.log,
    });
    return { ...r, audio };
  }

  const dryRun = (c: Context) => c.req.query('dryRun') === '1';

  app.get('/admin/library', async (c) => {
    try {
      return c.json({ languages: await deps.library.languages() });
    } catch (e) {
      return fail(c, e);
    }
  });

  app.get('/admin/library/:lang', async (c) => {
    try {
      return c.json(await deps.library.list(c.req.param('lang')));
    } catch (e) {
      return fail(c, e);
    }
  });

  app.put('/admin/library/:lang/items/:id', async (c) => {
    try {
      const lang = c.req.param('lang');
      const body = (await readJson(c)) as Record<string, unknown>;
      const o = upsertOptions.safeParse(body);
      if (!o.success)
        throw new LibraryValidationError(
          'options',
          o.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
        );
      const { status: _s, position: _p, ...item } = body;
      const r = await deps.library.upsert(
        lang,
        { ...item, id: c.req.param('id') },
        { ...o.data, dryRun: dryRun(c) },
      );
      deps.log?.(
        `/admin ${r.action} ${c.req.param('id')} v${r.version}${r.dryRun ? ' (essai)' : ''}`,
      );
      return c.json(await withAudio(lang, r));
    } catch (e) {
      return fail(c, e);
    }
  });

  app.delete('/admin/library/:lang/items/:id', async (c) => {
    try {
      const r = await deps.library.remove(c.req.param('lang'), c.req.param('id'), {
        dryRun: dryRun(c),
      });
      deps.log?.(`/admin delete ${c.req.param('id')} v${r.version}${r.dryRun ? ' (essai)' : ''}`);
      return c.json(r);
    } catch (e) {
      return fail(c, e);
    }
  });

  app.put('/admin/library/:lang/order', async (c) => {
    try {
      const body = orderBody.safeParse(await readJson(c));
      if (!body.success)
        throw new LibraryValidationError(
          'ordre',
          body.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
        );
      return c.json(await deps.library.reorder(c.req.param('lang'), body.data.ids));
    } catch (e) {
      return fail(c, e);
    }
  });

  app.get('/admin/library/:lang/revisions', async (c) => {
    try {
      const limit = Number(c.req.query('limit') ?? 50);
      return c.json(
        await deps.library.revisions(c.req.param('lang'), {
          itemId: c.req.query('item') || undefined,
          limit: Number.isFinite(limit) ? limit : 50,
        }),
      );
    } catch (e) {
      return fail(c, e);
    }
  });

  app.post('/admin/library/revisions/:rid/revert', async (c) => {
    try {
      const rid = Number(c.req.param('rid'));
      if (!Number.isInteger(rid)) throw new NotFoundError('Révision introuvable');
      const r = await deps.library.revert(rid);
      deps.log?.(`/admin revert #${rid} → ${r.action} v${r.version}`);
      const lang = r.item?.id.slice(0, 2) ?? '';
      return c.json(await withAudio(lang, r));
    } catch (e) {
      return fail(c, e);
    }
  });

  app.get('/admin/library/:lang/export', async (c) => {
    try {
      const file = await deps.library.export(c.req.param('lang'));
      if (!file) return c.json({ error: 'Pas de bibliothèque pour cette langue' }, 404);
      return c.json(file);
    } catch (e) {
      return fail(c, e);
    }
  });
}
