import { describe, expect, it } from 'vitest';

import { AI_BODY_LIMIT, createApp } from './app.js';
import { createClerkAuth } from './auth.js';
import { createMemoryBlobStore } from './blobStore.js';
import { createCredits, ROUTE_COSTS, ttsCost } from './credits.js';
import { pingDb } from './db/client.js';
import { createTestDb } from './db/testDb.js';
import { createStaticEntitlements } from './entitlements.js';
import { estimateSeconds } from './prompts/index.js';
import { buildTalkInstructions } from './realtime.js';
import { generateModelOutput } from './schemas.js';
import { createTestAccountPolicy } from './testAccounts.js';
import { UpstreamError, type TextAiService } from './textAi.js';
import { buildInstructions, type TtsService } from './tts.js';

/** App de test : crédits mémoire (par défaut 10 / jour) et cache voix mémoire. */
function testApp(dailyPerDevice = 10, budget = 10_000) {
  const credits = createCredits({ dailyPerDevice, dailyBudget: budget, monthlyBudget: budget });
  const app = createApp({
    textAi: fakeTextAi,
    tts: fakeTts,
    credits,
    ttsStore: createMemoryBlobStore(),
  });
  return { app, credits };
}

const fakeTextAi: TextAiService = {
  polishContext: async () => ({ context: 'Pitch de 30 s' }),
  generateModel: async () => ({
    title: 'Pitch — 30 s',
    kicker: 'Pitch · EN',
    kind: 'pitch',
    text: 'Hello.',
    estimatedSeconds: 5,
  }),
  modifyModel: async () => {
    throw new UpstreamError(502, 'IA indisponible');
  },
};

const fakeTts: TtsService = {
  synthesize: async () => new TextEncoder().encode('ID3fake-mp3').buffer as ArrayBuffer,
};

function post(
  app: ReturnType<typeof createApp>,
  path: string,
  body: unknown,
  headers: Record<string, string> = {},
) {
  return app.request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Device-Id': 'device-1234', ...headers },
    body: JSON.stringify(body),
  });
}

describe('proxy avec comptes', () => {
  function authedApp(plan: 'free' | 'pro') {
    const credits = createCredits({
      dailyPerDevice: 10,
      dailyPro: 50,
      dailyBudget: 1e4,
      monthlyBudget: 1e4,
    });
    const app = createApp({
      textAi: fakeTextAi,
      tts: fakeTts,
      credits,
      auth: createClerkAuth({
        verify: async (token) => {
          if (token !== 'good') throw new Error('bad');
          return { sub: 'user_1' };
        },
      }),
      entitlements: createStaticEntitlements(plan),
      ttsStore: createMemoryBlobStore(),
    });
    return { app, credits };
  }
  const body = { text: 'x', uiLanguage: 'fr', targetLanguage: 'en' };

  it('refuse sans jeton (401, code auth) et accepte un jeton valide', async () => {
    const { app, credits } = authedApp('free');
    const r = await post(app, '/polish-context', body);
    expect(r.status).toBe(401);
    expect((await r.json()).code).toBe('auth');
    const ok = await post(app, '/polish-context', body, { Authorization: 'Bearer good' });
    expect(ok.status).toBe(200);
    expect(ok.headers.get('x-credits-plan')).toBe('free');
    expect(ok.headers.get('x-credits-total')).toBe('10');
    // Compté par utilisateur, pas par appareil.
    expect(credits.status('u:user_1').remaining).toBe(10 - ROUTE_COSTS.polish);
    expect(credits.status('device-1234').remaining).toBe(10);
  });

  it('le plan pro élargit le quota ; /credits le renvoie', async () => {
    const { app } = authedApp('pro');
    const r = await app.request('/credits?refresh=1', {
      headers: { 'X-Device-Id': 'device-1234', Authorization: 'Bearer good' },
    });
    const j = await r.json();
    expect(j.plan).toBe('pro');
    expect(j.total).toBe(50);
    const anon = await app.request('/credits', { headers: { 'X-Device-Id': 'device-1234' } });
    expect(anon.status).toBe(401);
  });
});

describe('proxy', () => {
  const { app } = testApp(ROUTE_COSTS.polish * 2);

  it('health', async () => {
    const r = await app.request('/health');
    expect(await r.json()).toEqual({ ok: true });
  });

  it('exige un device id', async () => {
    const r = await post(
      app,
      '/polish-context',
      { text: 'x', uiLanguage: 'fr', targetLanguage: 'en' },
      { 'X-Device-Id': '' },
    );
    expect(r.status).toBe(400);
  });

  it('valide le corps', async () => {
    const r = await post(app, '/generate-model', { context: '' });
    expect(r.status).toBe(422);
    expect((await r.json()).issues).toContain('context');
  });

  it('relaie une génération, décompte les crédits et resserre les entrées identiques', async () => {
    const { app, credits } = testApp(20);
    const gen = { context: 'pitch', targetLanguage: 'en', accent: 'en-US' };
    const r1 = await post(app, '/generate-model', gen);
    expect(r1.status).toBe(200);
    expect(generateModelOutput.parse(await r1.json()).kind).toBe('pitch');
    expect(r1.headers.get('x-cache')).toBe('miss');
    expect(r1.headers.get('x-credits-remaining')).toBe(String(20 - ROUTE_COSTS.generate));
    expect(r1.headers.get('x-credits-total')).toBe('20');

    // Même entrée (retry après timeout, « Réessayer ») : servie du cache, gratuite.
    const r2 = await post(app, '/generate-model', gen);
    expect(r2.headers.get('x-cache')).toBe('hit');
    expect(credits.status('device-1234').remaining).toBe(20 - ROUTE_COSTS.generate);

    // Deux requêtes identiques en vol ne font qu'un appel amont.
    const body = { text: 'y', uiLanguage: 'fr', targetLanguage: 'en' };
    const [a, b] = await Promise.all([
      post(app, '/polish-context', body),
      post(app, '/polish-context', body),
    ]);
    expect([a.headers.get('x-cache'), b.headers.get('x-cache')].sort()).toEqual(['join', 'miss']);
    expect(credits.status('device-1234').remaining).toBe(
      20 - ROUTE_COSTS.generate - ROUTE_COSTS.polish,
    );
  });

  it('refuse quand les crédits du jour sont épuisés (429) ou le budget global (503)', async () => {
    const { app } = testApp(ROUTE_COSTS.polish);
    const p = (text: string) =>
      post(app, '/polish-context', { text, uiLanguage: 'fr', targetLanguage: 'en' });
    expect((await p('a')).status).toBe(200);
    const r = await p('b');
    expect(r.status).toBe(429);
    expect((await r.json()).code).toBe('credits');

    const tight = testApp(100, ROUTE_COSTS.polish).app;
    const t = (text: string) =>
      post(tight, '/polish-context', { text, uiLanguage: 'fr', targetLanguage: 'en' });
    expect((await t('a')).status).toBe(200);
    const rb = await t('b');
    expect(rb.status).toBe(503);
    expect((await rb.json()).code).toBe('budget');
  });

  it('mappe une erreur amont et rembourse les crédits', async () => {
    const { app, credits } = testApp();
    const r = await post(app, '/modify-model', {
      text: 'a',
      instruction: 'b',
      targetLanguage: 'en',
      accent: 'en-US',
    });
    expect(r.status).toBe(502);
    expect(credits.status('device-1234').remaining).toBe(10);
  });

  it('expose le solde et le barème', async () => {
    const { app } = testApp(42);
    const r = await app.request('/credits', { headers: { 'X-Device-Id': 'device-1234' } });
    const j = await r.json();
    expect(j.remaining).toBe(42);
    expect(j.total).toBe(42);
    expect(j.costs.generate).toBe(ROUTE_COSTS.generate);
    expect(j.resetAt).toMatch(/T00:00:00\.000Z$/);
  });
});

describe('tts', () => {
  const { app, credits } = testApp(10);
  const hello = { text: 'Hello.', language: 'anglais', accent: 'en-US', voice: 'female' };

  it('renvoie un MP3 binaire, puis le resert du cache sans crédit', async () => {
    const r = await post(app, '/tts', hello);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('audio/mpeg');
    expect(r.headers.get('x-cache')).toBe('miss');
    expect(new TextDecoder().decode(await r.arrayBuffer())).toBe('ID3fake-mp3');
    expect(credits.status('device-1234').remaining).toBe(10 - ttsCost('Hello.'));

    // Même texte à espaces près, autre appareil : cache partagé, gratuit.
    const r2 = await post(
      app,
      '/tts',
      { ...hello, text: '  Hello.\n' },
      { 'X-Device-Id': 'device-5678' },
    );
    expect(r2.headers.get('x-cache')).toBe('hit');
    expect(credits.status('device-5678').remaining).toBe(10);
  });

  it('valide la voix', async () => {
    const r = await post(app, '/tts', {
      text: 'Hello.',
      language: 'anglais',
      accent: 'en-US',
      voice: 'robot',
    });
    expect(r.status).toBe(422);
  });

  it('construit des instructions avec accent et voix personnalisée', () => {
    const s = buildInstructions({
      text: 'x',
      language: 'anglais',
      accent: 'en-GB',
      voice: 'custom',
      voiceHint: 'grave et posée',
    });
    expect(s).toMatch(/accent britannique/);
    expect(s).toMatch(/grave et posée/);
    expect(
      buildInstructions({ text: 'x', language: 'japonais', accent: 'ja-JP', voice: 'female' }),
    ).toMatch(/accent ja-JP/);
  });
});

describe('crédits', () => {
  it('se réinitialisent le jour suivant et coûtent selon la route', () => {
    let t = Date.UTC(2026, 8, 12, 10);
    const c = createCredits({
      dailyPerDevice: 3,
      dailyBudget: 100,
      monthlyBudget: 100,
      now: () => t,
    });
    const r = c.reserve('d', 3);
    expect(r.ok).toBe(true);
    expect(c.reserve('d', 1)).toEqual({ ok: false, reason: 'device' });
    if (r.ok) r.refund();
    expect(c.status('d').remaining).toBe(3);
    c.reserve('d', 3);
    t += 24 * 3600 * 1000;
    expect(c.status('d').remaining).toBe(3);
    expect(c.usage().day).toBe(0);
    expect(c.usage().month).toBe(3);
    expect(ttsCost('a'.repeat(450))).toBe(3);
    expect(ttsCost('a'.repeat(60))).toBe(2);
  });
});

describe('prompts', () => {
  it('estimateSeconds ≈ 2,5 mots/s', () => {
    expect(estimateSeconds('mot '.repeat(50))).toBe(20);
  });
});

describe('conversation en direct', () => {
  const talkInput = {
    title: 'Pitch investisseurs — 30 s',
    kind: 'pitch',
    context: 'Un pitch de trente secondes pour un investisseur',
    modelText: 'Hello, I am Miguel.',
    targetLanguage: 'en',
    accent: 'en-US',
    voice: 'female',
  };

  it('signe une clé éphémère, réserve le forfait, jamais de cache', async () => {
    const credits = createCredits({ dailyPerDevice: 50, dailyBudget: 1000, monthlyBudget: 1000 });
    let calls = 0;
    const app = createApp({
      textAi: fakeTextAi,
      tts: fakeTts,
      credits,
      ttsStore: createMemoryBlobStore(),
      realtime: {
        model: 'gpt-realtime-2.1',
        mint: async () => {
          calls++;
          return {
            clientSecret: 'ek_test',
            expiresAt: 1,
            model: 'gpt-realtime-2.1',
            maxSeconds: 240,
          };
        },
      },
    });
    const r1 = await post(app, '/realtime/session', talkInput);
    expect(r1.status).toBe(200);
    expect(await r1.json()).toMatchObject({ clientSecret: 'ek_test', maxSeconds: 240 });
    expect(r1.headers.get('X-Credits-Remaining')).toBe(String(50 - ROUTE_COSTS.talk));
    const r2 = await post(app, '/realtime/session', talkInput);
    expect(r2.status).toBe(200);
    expect(calls).toBe(2);
    expect(r2.headers.get('X-Credits-Remaining')).toBe(String(50 - 2 * ROUTE_COSTS.talk));
    const r3 = await post(app, '/realtime/session', talkInput);
    expect(r3.status).toBe(429);
  });

  it('rembourse quand OpenAI refuse, et répond 503 si la route est désactivée', async () => {
    const credits = createCredits({ dailyPerDevice: 50, dailyBudget: 1000, monthlyBudget: 1000 });
    const failing = createApp({
      textAi: fakeTextAi,
      tts: fakeTts,
      credits,
      ttsStore: createMemoryBlobStore(),
      realtime: {
        model: 'x',
        mint: async () => {
          throw new UpstreamError(502, 'Conversation indisponible');
        },
      },
    });
    const r = await post(failing, '/realtime/session', talkInput);
    expect(r.status).toBe(502);
    expect(credits.status('device-1234').remaining).toBe(50);

    const off = createApp({
      textAi: fakeTextAi,
      tts: fakeTts,
      credits,
      ttsStore: createMemoryBlobStore(),
    });
    const r2 = await post(off, '/realtime/session', talkInput);
    expect(r2.status).toBe(503);
    const c = await (
      await off.request('/credits', { headers: { 'X-Device-Id': 'device-1234' } })
    ).json();
    expect(c).toMatchObject({ talkEnabled: false });
  });

  it('écrit le rôle du partenaire dans la langue cible', () => {
    const text = buildTalkInstructions({ ...talkInput, kind: 'interview' } as never);
    expect(text).toContain('recruteur');
    expect(text).toContain('anglais');
    expect(text).toContain('Pitch investisseurs');
  });
});

describe('comptes de test Clerk (+clerk_test)', () => {
  function appWithUsers(
    emails: Record<string, string>,
    reviewEmails: string[] = [],
    emptyEmails: string[] = [],
  ) {
    const credits = createCredits({ dailyPerDevice: 60, dailyBudget: 1e4, monthlyBudget: 1e4 });
    let upstream = 0;
    const app = createApp({
      textAi: {
        ...fakeTextAi,
        polishContext: async () => {
          upstream++;
          return { context: 'ok' };
        },
      },
      tts: fakeTts,
      credits,
      // Jeton = identifiant utilisateur ; l'adresse vient de la revendication `email`.
      auth: createClerkAuth({ verify: async (token) => ({ sub: token, email: emails[token] }) }),
      testAccounts: createTestAccountPolicy({ reviewEmails, emptyEmails }),
      ttsStore: createMemoryBlobStore(),
    });
    return { app, credits, upstream: () => upstream };
  }
  const as = (user: string) => ({ Authorization: `Bearer ${user}` });
  const body = { text: 'x', uiLanguage: 'fr', targetLanguage: 'en' };

  it('refuse les routes IA (403 test_account) sans dépenser de crédit ni appeler OpenAI', async () => {
    const { app, credits, upstream } = appWithUsers({ user_bot: 'bot+clerk_test@x.io' });
    const r = await post(app, '/polish-context', body, as('user_bot'));
    expect(r.status).toBe(403);
    expect(await r.json()).toMatchObject({ code: 'test_account' });
    expect(upstream()).toBe(0);
    expect(credits.status('u:user_bot').remaining).toBe(60);
    expect(credits.usage().day).toBe(0);

    const tts = await post(
      app,
      '/tts',
      { text: 'Bonjour.', language: 'français', accent: 'fr-FR', voice: 'male' },
      as('user_bot'),
    );
    expect(tts.status).toBe(403);
    expect(credits.usage().day).toBe(0);
  });

  it('les adresses de REVIEW_EMAILS et les vrais comptes passent', async () => {
    const { app } = appWithUsers(
      { user_review: 'Allowed+clerk_test@example.com', user_real: 'real@x.io' },
      ['allowed+clerk_test@example.com'],
    );
    expect((await post(app, '/polish-context', body, as('user_review'))).status).toBe(200);
    expect(
      (await post(app, '/polish-context', { ...body, text: 'y' }, as('user_real'))).status,
    ).toBe(200);
  });

  it('REVIEW_EMPTY_EMAILS : solde à 0 et refus « crédits épuisés », comme un vrai compte à sec', async () => {
    const { app, credits, upstream } = appWithUsers(
      { user_empty: 'drained+clerk_test@example.com', user_real: 'real@x.io' },
      [],
      ['drained+clerk_test@example.com'],
    );
    const status = await app.request('/credits', {
      headers: { 'X-Device-Id': 'device-1234', ...as('user_empty') },
    });
    expect(await status.json()).toMatchObject({ remaining: 0, total: 60, plan: 'free' });

    const r = await post(app, '/polish-context', body, as('user_empty'));
    expect(r.status).toBe(429);
    expect(await r.json()).toMatchObject({ code: 'credits' });
    expect(r.headers.get('x-credits-remaining')).toBe('0');
    expect(r.headers.get('x-credits-total')).toBe('60');
    expect(upstream()).toBe(0);
    expect(credits.usage().day).toBe(0);

    // Le cache (gratuit) lui reste servi, comme à tout compte à court de crédits.
    expect((await post(app, '/polish-context', body, as('user_real'))).status).toBe(200);
    const hit = await post(app, '/polish-context', body, as('user_empty'));
    expect(hit.status).toBe(200);
    expect(hit.headers.get('x-cache')).toBe('hit');
  });

  it('ce qui est déjà en cache (gratuit) reste servi au compte de test', async () => {
    const { app, upstream } = appWithUsers({
      user_real: 'real@x.io',
      user_bot: 'bot+clerk_test@x.io',
    });
    expect((await post(app, '/polish-context', body, as('user_real'))).status).toBe(200);
    const r = await post(app, '/polish-context', body, as('user_bot'));
    expect(r.status).toBe(200);
    expect(r.headers.get('x-cache')).toBe('hit');
    expect(upstream()).toBe(1);
  });
});

describe('taille des requêtes', () => {
  it('refuse un corps trop gros (413) avant toute dépense', async () => {
    const { app, credits } = testApp(10);
    const big = { text: 'a'.repeat(AI_BODY_LIMIT), uiLanguage: 'fr', targetLanguage: 'en' };
    const r = await post(app, '/polish-context', big);
    expect(r.status).toBe(413);
    expect((await r.json()).code).toBe('too_large');
    // Même refus quand la taille est annoncée d'avance.
    const announced = await app.request('/tts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Device-Id': 'device-1234',
        'Content-Length': String(AI_BODY_LIMIT + 1),
      },
      body: 'x'.repeat(AI_BODY_LIMIT + 1),
    });
    expect(announced.status).toBe(413);
    expect(credits.status('device-1234').remaining).toBe(10);
    // Une entrée normale passe toujours.
    expect(
      (await post(app, '/polish-context', { text: 'ok', uiLanguage: 'fr', targetLanguage: 'en' }))
        .status,
    ).toBe(200);
  });
});

describe('/ready', () => {
  const base = () => ({
    textAi: fakeTextAi,
    tts: fakeTts,
    credits: createCredits({ dailyPerDevice: 1, dailyBudget: 1, monthlyBudget: 1 }),
    ttsStore: createMemoryBlobStore(),
  });

  it('200 sans base ; 200 / 503 selon que Postgres répond', async () => {
    expect((await createApp(base()).request('/ready')).status).toBe(200);

    const { db, close } = await createTestDb();
    const app = createApp({ ...base(), ready: () => pingDb(db) });
    const ok = await app.request('/ready');
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ ok: true });
    await close();
    const down = await app.request('/ready');
    expect(down.status).toBe(503);
    expect(await down.json()).toEqual({ ok: false });
    // La sonde de vie ne dépend pas de la base.
    expect((await app.request('/health')).status).toBe(200);
  });
});
