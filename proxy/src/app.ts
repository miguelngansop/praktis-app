import { Hono, type Context } from 'hono';
import { logger } from 'hono/logger';
import type { z } from 'zod';

import { mountLibraryAdmin } from './admin.js';
import { createDeviceAuth, type Authenticator, type Identity } from './auth.js';
import type { BlobStore } from './blobStore.js';
import { ROUTE_COSTS, TTS_CHARS_PER_CREDIT, ttsCost, type Credits } from './credits.js';
import { createStaticEntitlements, type Entitlements, type Plan } from './entitlements.js';
import { stableHash } from './hash.js';
import type { LibraryAdmin } from './db/library.js';
import { createStaticLibrary, type LibrarySource } from './library.js';
import { createResponseCache, type ResponseCache } from './responseCache.js';
import type { RealtimeService } from './realtime.js';
import {
  generateModelInput,
  modifyModelInput,
  polishContextInput,
  realtimeSessionInput,
  ttsInput,
} from './schemas.js';
import { UpstreamError, type TextAiService } from './textAi.js';
import { ttsCacheKey, type TtsService } from './tts.js';

export interface Deps {
  textAi: TextAiService;
  tts: TtsService;
  /** Conversation en direct ; absent = route désactivée (503). */
  realtime?: RealtimeService;
  credits: Credits;
  /** Qui appelle : utilisateur Clerk (production) ou appareil (défaut, développement). */
  auth?: Authenticator;
  /** Plan de chaque utilisateur (RevenueCat) ; défaut : tout le monde en gratuit. */
  entitlements?: Entitlements;
  /** Cache des audios synthétisés (mémoire en test, disque en production). */
  ttsStore: BlobStore;
  /** Bibliothèque de situations (fichiers ou Postgres) ; absente = 404 pour toute langue. */
  libraries?: LibrarySource;
  /** Édition de la bibliothèque (`/admin/library`) ; absente = routes inexistantes (404). */
  admin?: { library: LibraryAdmin; token: string };
  /** Cache des réponses texte ; par défaut 1 h / 500 entrées. */
  responseCache?: ResponseCache<unknown>;
  log?: (line: string) => void;
}

type ErrorStatus = 429 | 500 | 502 | 503;

/** Appelant identifié, avec son plan (lu une fois par requête). */
interface Caller extends Identity {
  plan: Plan;
}

/**
 * Application Hono : 3 routes texte, /tts, /realtime/session, /library, /credits, /health, et
 * `/admin/library` quand l'édition est configurée.
 * Ordre économique de chaque route : identification → validation → cache (gratuit) →
 * réservation de crédits → appel amont (remboursé en échec). Journalise latence/erreurs,
 * jamais le contenu.
 */
export function createApp({
  textAi,
  tts,
  realtime,
  credits,
  auth = createDeviceAuth(),
  entitlements = createStaticEntitlements('free'),
  ttsStore,
  libraries = createStaticLibrary(new Map()),
  admin,
  responseCache,
  log,
}: Deps) {
  const app = new Hono();
  if (log) app.use(logger(log));
  const cache = responseCache ?? createResponseCache<unknown>({ ttlMs: 60 * 60 * 1000, max: 500 });

  app.get('/health', (c) => c.json({ ok: true }));

  /**
   * Bibliothèque : catalogue d'une langue, public et gratuit (pas d'identification : rien à
   * compter). `ETag` sur le contenu, 304 si l'app a déjà la version.
   */
  app.get('/library', async (c) => {
    const lang = (c.req.query('lang') ?? '').toLowerCase();
    let catalog;
    try {
      catalog = await libraries.get(lang);
    } catch {
      // Base injoignable et rien en cache : l'app garde son propre catalogue local.
      return c.json({ error: 'Bibliothèque momentanément indisponible' }, 503);
    }
    if (!catalog) return c.json({ error: 'Pas de bibliothèque pour cette langue' }, 404);
    c.header('ETag', catalog.etag);
    c.header('Cache-Control', 'public, max-age=3600');
    if (c.req.header('If-None-Match') === catalog.etag) return c.body(null, 304);
    return c.json({ language: catalog.language, version: catalog.version, items: catalog.items });
  });

  if (admin) mountLibraryAdmin(app, { ...admin, tts, ttsStore, log });

  /** Qui appelle, et à quel plan ; sinon la réponse d'erreur (400 appareil, 401 jeton). */
  async function identify(c: Context, opts: { fresh?: boolean } = {}): Promise<Caller | Response> {
    const id = await auth.identify({
      authorization: c.req.header('Authorization'),
      deviceId: c.req.header('X-Device-Id'),
    });
    if ('error' in id) {
      return id.error === 'device'
        ? c.json({ error: 'X-Device-Id manquant' }, 400)
        : c.json({ error: 'Connexion requise', code: 'auth' }, 401);
    }
    const plan = id.userId ? await entitlements.planFor(id.userId, opts) : 'free';
    return { ...id, plan };
  }

  /** Solde de l'appelant + barème, pour l'affichage dans l'app. `?refresh=1` relit le plan. */
  app.get('/credits', async (c) => {
    const caller = await identify(c, { fresh: c.req.query('refresh') === '1' });
    if (caller instanceof Response) return caller;
    return c.json({
      ...credits.status(caller.subject, caller.plan),
      plan: caller.plan,
      costs: { ...ROUTE_COSTS, ttsBase: 1, ttsCharsPerCredit: TTS_CHARS_PER_CREDIT },
      talkEnabled: !!realtime,
    });
  });

  function creditHeaders(c: Context, caller: Caller, extra: Record<string, string> = {}) {
    const s = credits.status(caller.subject, caller.plan);
    c.header('X-Credits-Remaining', String(s.remaining));
    c.header('X-Credits-Total', String(s.total));
    c.header('X-Credits-Reset', s.resetAt);
    c.header('X-Credits-Plan', caller.plan);
    for (const [k, v] of Object.entries(extra)) c.header(k, v);
  }

  function denied(c: Context, reason: 'device' | 'budget', caller: Caller) {
    creditHeaders(c, caller);
    return reason === 'device'
      ? c.json({ error: 'Crédits du jour épuisés', code: 'credits' }, 429)
      : c.json({ error: 'Le service IA a atteint sa limite du jour', code: 'budget' }, 503);
  }

  /** Identification + lecture + validation ; renvoie soit l'entrée, soit une réponse d'erreur. */
  async function parseBody<I extends z.ZodTypeAny>(
    c: Context,
    schema: I,
  ): Promise<{ input: z.infer<I>; caller: Caller } | Response> {
    const caller = await identify(c);
    if (caller instanceof Response) return caller;
    let body: unknown;
    try {
      body = await c.req.json();
    } catch {
      return c.json({ error: 'JSON invalide' }, 400);
    }
    const parsed = schema.safeParse(body);
    if (!parsed.success)
      return c.json(
        { error: 'Entrée invalide', issues: parsed.error.issues.map((i) => i.path.join('.')) },
        422,
      );
    return { input: parsed.data as z.infer<I>, caller };
  }

  function route<I extends z.ZodTypeAny>(
    path: string,
    schema: I,
    cost: number,
    handler: (input: z.infer<I>) => Promise<unknown>,
  ) {
    app.post(path, async (c) => {
      const parsed = await parseBody(c, schema);
      if (parsed instanceof Response) return parsed;
      const { input, caller } = parsed;
      const key = stableHash([path, input]);
      const started = Date.now();
      try {
        const { value, source } = await cache.getOrCompute(key, async () => {
          const r = credits.reserve(caller.subject, cost, caller.plan);
          if (!r.ok) throw new Denied(r.reason);
          try {
            return await handler(input);
          } catch (e) {
            r.refund();
            throw e;
          }
        });
        creditHeaders(c, caller, { 'X-Cache': source });
        log?.(`${path} ${source} ${Date.now() - started}ms`);
        return c.json(value);
      } catch (e) {
        if (e instanceof Denied) return denied(c, e.reason, caller);
        const status = e instanceof UpstreamError ? e.status : 500;
        log?.(`${path} error ${status} ${Date.now() - started}ms`);
        return c.json({ error: e instanceof Error ? e.message : 'Erreur' }, status as ErrorStatus);
      }
    });
  }

  route('/polish-context', polishContextInput, ROUTE_COSTS.polish, (i) => textAi.polishContext(i));
  route('/generate-model', generateModelInput, ROUTE_COSTS.generate, (i) =>
    textAi.generateModel(i),
  );
  route('/modify-model', modifyModelInput, ROUTE_COSTS.modify, (i) => textAi.modifyModel(i));

  // Synthèse vocale : audio adressé par contenu — un texte déjà synthétisé (par n'importe quel
  // appareil) est resservi sans crédit ; sinon réservation, appel amont, mise en cache.
  const ttsInflight = new Map<string, Promise<Uint8Array>>();
  app.post('/tts', async (c) => {
    const parsed = await parseBody(c, ttsInput);
    if (parsed instanceof Response) return parsed;
    const { input, caller } = parsed;
    const key = ttsCacheKey(input);
    const started = Date.now();

    const send = (bytes: Uint8Array, source: 'hit' | 'join' | 'miss') => {
      creditHeaders(c, caller, { 'X-Cache': source });
      log?.(`/tts ${source} ${Date.now() - started}ms ${bytes.byteLength}o`);
      return c.body(toArrayBuffer(bytes), 200, {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'private, max-age=86400',
      });
    };

    try {
      const cached = ttsStore.get(key);
      if (cached) return send(cached, 'hit');
      const pending = ttsInflight.get(key);
      if (pending) return send(await pending, 'join');

      const r = credits.reserve(caller.subject, ttsCost(input.text), caller.plan);
      if (!r.ok) return denied(c, r.reason, caller);
      const synth = synthesizeAndStore(input, key)
        .catch((e: unknown) => {
          r.refund();
          throw e;
        })
        .finally(() => ttsInflight.delete(key));
      ttsInflight.set(key, synth);
      return send(await synth, 'miss');
    } catch (e) {
      return ttsError(c, e, caller, started);
    }
  });

  // Conversation en direct : jamais de cache (une clé éphémère par appel), forfait réservé avant
  // la signature et rendu si OpenAI refuse. L'app coupe d'elle-même après `maxSeconds`.
  app.post('/realtime/session', async (c) => {
    const parsed = await parseBody(c, realtimeSessionInput);
    if (parsed instanceof Response) return parsed;
    const { input, caller } = parsed;
    const started = Date.now();
    if (!realtime) {
      creditHeaders(c, caller);
      return c.json({ error: 'Conversation en direct désactivée sur ce serveur' }, 503);
    }
    const r = credits.reserve(caller.subject, ROUTE_COSTS.talk, caller.plan);
    if (!r.ok) return denied(c, r.reason, caller);
    try {
      const session = await realtime.mint(input);
      creditHeaders(c, caller, { 'X-Cache': 'miss' });
      log?.(`/realtime/session miss ${Date.now() - started}ms`);
      return c.json(session);
    } catch (e) {
      r.refund();
      const status = e instanceof UpstreamError ? e.status : 500;
      log?.(`/realtime/session error ${status} ${Date.now() - started}ms`);
      creditHeaders(c, caller);
      return c.json({ error: e instanceof Error ? e.message : 'Erreur' }, status as ErrorStatus);
    }
  });

  async function synthesizeAndStore(input: z.infer<typeof ttsInput>, key: string) {
    const bytes = new Uint8Array(await tts.synthesize(input));
    ttsStore.put(key, bytes);
    return bytes;
  }

  function ttsError(c: Context, e: unknown, caller: Caller, started: number) {
    const status = e instanceof UpstreamError ? e.status : 500;
    log?.(`/tts error ${status} ${Date.now() - started}ms`);
    creditHeaders(c, caller);
    return c.json({ error: e instanceof Error ? e.message : 'Erreur' }, status as ErrorStatus);
  }

  return app;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

class Denied extends Error {
  constructor(public readonly reason: 'device' | 'budget') {
    super(reason);
  }
}
