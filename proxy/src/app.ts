import { Hono, type Context } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { logger } from 'hono/logger';
import type { z } from 'zod';

import { mountLibraryAdmin } from './admin.js';
import {
  ALIGN_MODEL,
  ALIGN_VERSION,
  audioDigest,
  decodeAlignment,
  encodeAlignment,
  whisperLanguage,
  type Alignment,
  type AlignService,
} from './align.js';
import { createDeviceAuth, type Authenticator, type Identity } from './auth.js';
import { createMemoryBlobStore, type BlobStore } from './blobStore.js';
import {
  ROUTE_COSTS,
  TTS_CHARS_PER_CREDIT,
  ttsCost,
  type Credits,
  type DenyReason,
  type Reservation,
} from './credits.js';
import { createStaticEntitlements, type Entitlements, type Plan } from './entitlements.js';
import { normalizeSpeechText, stableHash } from './hash.js';
import type { LibraryAdmin } from './db/library.js';
import { createStaticLibrary, type LibrarySource } from './library.js';
import { createRateLimiter } from './rateLimit.js';
import { createResponseCache, type ResponseCache } from './responseCache.js';
import type { RealtimeService } from './realtime.js';
import {
  alignInput,
  generateModelInput,
  modifyModelInput,
  polishContextInput,
  realtimeSessionInput,
  ttsInput,
} from './schemas.js';
import { UpstreamError, type TextAiService } from './textAi.js';
import type { TestAccountPolicy } from './testAccounts.js';
import { ttsCacheKey, type TtsService } from './tts.js';

/**
 * Taille maximale du corps des routes IA. L'entrée valide la plus lourde (conversation : contexte
 * 4 000 + texte 6 000 caractères) tient en ~32 Ko même tout en caractères accentués ; au-delà,
 * on refuse avant de lire, sans charger la mémoire pour un corps qui serait rejeté de toute façon.
 */
export const AI_BODY_LIMIT = 64 * 1024;

/** Délai maximal de la sonde `/ready` : une base qui ne répond pas = pas prêt. */
const READY_TIMEOUT_MS = 3000;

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
  /** Comptes de test Clerk (`+clerk_test`) refusés là où des crédits seraient dépensés. */
  testAccounts?: TestAccountPolicy;
  /**
   * Sonde de `/ready` (base de données…) : rejette si une dépendance manque. Absente = toujours
   * prêt. `/health` reste une simple sonde de vie.
   */
  ready?: () => Promise<void>;
  /** Alignement mot à mot des audios (Whisper) ; absent = `/tts/align` en 404 (l'app estime). */
  aligner?: AlignService;
  /** Cache des alignements (JSON) ; défaut : mémoire, 5 Mo. */
  alignStore?: BlobStore;
  /** Alignements calculés (appels Whisper) par identité et par heure ; défaut 120. */
  alignHourlyLimit?: number;
  log?: (line: string) => void;
}

type ErrorStatus = 429 | 500 | 502 | 503;

/** Appelant identifié, avec son plan (lu une fois par requête). */
interface Caller extends Identity {
  plan: Plan;
  /** Compte de test Clerk non autorisé : servi depuis le cache, jamais sur crédits. */
  testAccount?: boolean;
  /** Compte de revue `REVIEW_EMPTY_EMAILS` : crédits du jour toujours épuisés (cache servi). */
  emptyCredits?: boolean;
}

type RefusalReason = DenyReason | 'test_account';

/**
 * Application Hono : 3 routes texte, /tts, /tts/align, /realtime/session, /library, /credits, /health,
 * /ready, et `/admin/library` quand l'édition est configurée.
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
  testAccounts,
  ready,
  aligner,
  alignStore = createMemoryBlobStore(5 * 1024 * 1024),
  alignHourlyLimit = 120,
  log,
}: Deps) {
  const app = new Hono();
  if (log) app.use(logger(log));
  const cache = responseCache ?? createResponseCache<unknown>({ ttlMs: 60 * 60 * 1000, max: 500 });

  app.get('/health', (c) => c.json({ ok: true }));

  /**
   * Disponibilité : la base répond (quand il y en a une). 503 sinon, ou pendant l'arrêt — un
   * répartiteur cesse alors d'envoyer du trafic, alors que `/health` dit seulement « vivant ».
   */
  app.get('/ready', async (c) => {
    if (!ready) return c.json({ ok: true });
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        ready(),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error('délai dépassé')), READY_TIMEOUT_MS);
        }),
      ]);
      return c.json({ ok: true });
    } catch (e) {
      log?.(`/ready indisponible (${(e as Error).message})`);
      return c.json({ ok: false }, 503);
    } finally {
      clearTimeout(timer);
    }
  });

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

  /**
   * Qui appelle, et à quel plan ; sinon la réponse d'erreur (400 appareil, 401 jeton). `metered`
   * (routes IA) vérifie en plus le compte de test : la lecture de l'adresse n'est faite que là.
   */
  async function identify(
    c: Context,
    opts: { fresh?: boolean; metered?: boolean } = {},
  ): Promise<Caller | Response> {
    const id = await auth.identify({
      authorization: c.req.header('Authorization'),
      deviceId: c.req.header('X-Device-Id'),
    });
    if ('error' in id) {
      return id.error === 'device'
        ? c.json({ error: 'X-Device-Id manquant' }, 400)
        : c.json({ error: 'Connexion requise', code: 'auth' }, 401);
    }
    if (opts.metered && testAccounts && (await testAccounts.isBlocked(id)))
      // Inutile d'interroger RevenueCat : ce compte ne dépensera rien.
      return { ...id, plan: 'free', testAccount: true };
    if (testAccounts && (await testAccounts.isEmpty(id)))
      return { ...id, plan: 'free', emptyCredits: true };
    const plan = id.userId ? await entitlements.planFor(id.userId, { fresh: opts.fresh }) : 'free';
    return { ...id, plan };
  }

  /** Solde affiché : celui du compteur, sauf compte de revue à sec (0 sur le quota normal). */
  function balance(caller: Caller) {
    const s = credits.status(caller.subject, caller.plan);
    return caller.emptyCredits ? { ...s, remaining: 0 } : s;
  }

  /** Solde de l'appelant + barème, pour l'affichage dans l'app. `?refresh=1` relit le plan. */
  app.get('/credits', async (c) => {
    const caller = await identify(c, { fresh: c.req.query('refresh') === '1' });
    if (caller instanceof Response) return caller;
    return c.json({
      ...balance(caller),
      plan: caller.plan,
      costs: { ...ROUTE_COSTS, ttsBase: 1, ttsCharsPerCredit: TTS_CHARS_PER_CREDIT },
      talkEnabled: !!realtime,
    });
  });

  function creditHeaders(c: Context, caller: Caller, extra: Record<string, string> = {}) {
    const s = balance(caller);
    c.header('X-Credits-Remaining', String(s.remaining));
    c.header('X-Credits-Total', String(s.total));
    c.header('X-Credits-Reset', s.resetAt);
    c.header('X-Credits-Plan', caller.plan);
    for (const [k, v] of Object.entries(extra)) c.header(k, v);
  }

  /**
   * Réserve les crédits de l'appelant. Un compte de test est refusé exactement ici : ce qui est
   * déjà en cache (gratuit) lui reste servi, rien de ce qui coûte ne part chez OpenAI.
   */
  function reserve(
    caller: Caller,
    cost: number,
  ): Reservation | { ok: false; reason: RefusalReason } {
    if (caller.testAccount) return { ok: false, reason: 'test_account' };
    // Même refus qu'un vrai compte à court de crédits : l'app affiche l'écran normal.
    if (caller.emptyCredits) return { ok: false, reason: 'device' };
    return credits.reserve(caller.subject, cost, caller.plan);
  }

  function denied(c: Context, reason: RefusalReason, caller: Caller) {
    if (reason === 'test_account')
      return c.json(
        {
          error: 'Compte de test : l’IA n’est pas disponible pour ce compte',
          code: 'test_account',
        },
        403,
      );
    creditHeaders(c, caller);
    return reason === 'device'
      ? c.json({ error: 'Crédits du jour épuisés', code: 'credits' }, 429)
      : c.json({ error: 'Le service IA a atteint sa limite du jour', code: 'budget' }, 503);
  }

  /** Corps trop gros : refusé avant toute lecture, identification ou crédit. */
  const aiBodyLimit = bodyLimit({
    maxSize: AI_BODY_LIMIT,
    onError: (c) => c.json({ error: 'Requête trop volumineuse', code: 'too_large' }, 413),
  });

  /** Identification + lecture + validation ; renvoie soit l'entrée, soit une réponse d'erreur. */
  async function parseBody<I extends z.ZodTypeAny>(
    c: Context,
    schema: I,
  ): Promise<{ input: z.infer<I>; caller: Caller } | Response> {
    const caller = await identify(c, { metered: true });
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
    app.post(path, aiBodyLimit, async (c) => {
      const parsed = await parseBody(c, schema);
      if (parsed instanceof Response) return parsed;
      const { input, caller } = parsed;
      const key = stableHash([path, input]);
      const started = Date.now();
      try {
        const { value, source } = await cache.getOrCompute(
          key,
          async () => {
            const r = reserve(caller, cost);
            if (!r.ok) throw new Denied(r.reason);
            try {
              return await handler(input);
            } catch (e) {
              r.refund();
              throw e;
            }
          },
          // Un refus de crédits est celui de l'appelant d'origine : une requête identique qui
          // l'avait rejoint retente pour son propre compte au lieu d'échouer avec lui.
          { isPrivateError: (e) => e instanceof Denied },
        );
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
  app.post('/tts', aiBodyLimit, async (c) => {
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

      const r = reserve(caller, ttsCost(input.text));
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

  // Alignement mot à mot (surlignage « karaoké ») d'un audio que le proxy a déjà : même entrée
  // que `/tts`, plus l'empreinte du fichier lu par l'app. Gratuit pour l'utilisateur (Whisper
  // ≈ 0,6 c$/min), mais identifié, limité par heure, et calculé une seule fois par audio. Audio
  // absent ou différent → 404 : l'app garde son estimation.
  const alignInflight = new Map<string, Promise<Alignment>>();
  const alignLimiter = createRateLimiter({ limit: alignHourlyLimit, windowMs: 60 * 60 * 1000 });
  app.post('/tts/align', aiBodyLimit, async (c) => {
    const parsed = await parseBody(c, alignInput);
    if (parsed instanceof Response) return parsed;
    const { input, caller } = parsed;
    const started = Date.now();
    const notFound = (error: string, code: string) => {
      log?.(`/tts/align ${code} ${Date.now() - started}ms`);
      return c.json({ error, code }, 404);
    };
    if (!aligner) return notFound('Alignement désactivé sur ce serveur', 'align_disabled');

    const key = ttsCacheKey(input);
    const audio = ttsStore.get(key) ?? (await ttsInflight.get(key)?.catch(() => null)) ?? null;
    if (!audio) return notFound('Audio introuvable sur le serveur', 'no_audio');
    const digest = audioDigest(audio);
    if (input.audioSha256 && input.audioSha256 !== digest)
      return notFound('Cet audio n’est plus celui du serveur', 'audio_mismatch');
    const alignKey = stableHash([
      'align',
      ALIGN_VERSION,
      ALIGN_MODEL,
      digest,
      normalizeSpeechText(input.text),
    ]);

    const send = (value: Alignment, source: 'hit' | 'join' | 'miss') => {
      log?.(`/tts/align ${source} ${Date.now() - started}ms`);
      c.header('X-Cache', source);
      c.header('Cache-Control', 'private, max-age=86400');
      return c.json(value);
    };

    try {
      const cached = decodeAlignment(alignStore.get(alignKey));
      if (cached) return send(cached, 'hit');
      const pending = alignInflight.get(alignKey);
      if (pending) return send(await pending, 'join');
      // Comme ailleurs : un compte de test n'envoie rien chez OpenAI.
      if (caller.testAccount) return denied(c, 'test_account', caller);
      if (!alignLimiter.take(caller.subject)) {
        log?.(`/tts/align limited ${Date.now() - started}ms`);
        return c.json(
          { error: 'Trop d’alignements demandés, réessaie plus tard', code: 'rate_limit' },
          429,
        );
      }
      const job = aligner
        .align(audio, input.text, whisperLanguage(input.accent))
        .then((a) => {
          alignStore.put(alignKey, encodeAlignment(a));
          return a;
        })
        .finally(() => alignInflight.delete(alignKey));
      alignInflight.set(alignKey, job);
      return send(await job, 'miss');
    } catch (e) {
      const status = e instanceof UpstreamError ? e.status : 500;
      log?.(`/tts/align error ${status} ${Date.now() - started}ms`);
      return c.json({ error: e instanceof Error ? e.message : 'Erreur' }, status as ErrorStatus);
    }
  });

  // Conversation en direct : jamais de cache (une clé éphémère par appel), forfait réservé avant
  // la signature et rendu si OpenAI refuse. L'app coupe d'elle-même après `maxSeconds`.
  app.post('/realtime/session', aiBodyLimit, async (c) => {
    const parsed = await parseBody(c, realtimeSessionInput);
    if (parsed instanceof Response) return parsed;
    const { input, caller } = parsed;
    const started = Date.now();
    if (!realtime) {
      creditHeaders(c, caller);
      return c.json({ error: 'Conversation en direct désactivée sur ce serveur' }, 503);
    }
    const r = reserve(caller, ROUTE_COSTS.talk);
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
  constructor(public readonly reason: RefusalReason) {
    super(reason);
  }
}
