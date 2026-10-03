import type OpenAI from 'openai';
import { describe, expect, it, vi } from 'vitest';

import {
  alignWords,
  audioDigest,
  createAligner,
  matchScore,
  normalizeToken,
  sourceWords,
  whisperLanguage,
  type TranscribedWord,
} from './align.js';
import { AI_BODY_LIMIT, createApp } from './app.js';
import { createClerkAuth } from './auth.js';
import { createMemoryBlobStore, type BlobStore } from './blobStore.js';
import { createCredits } from './credits.js';
import { createRateLimiter } from './rateLimit.js';
import { createTestAccountPolicy } from './testAccounts.js';
import { UpstreamError, type TextAiService } from './textAi.js';
import { ttsCacheKey, type TtsService } from './tts.js';

/** Transcription factice : mots et temps donnés à la main (`[mot, début, fin]`). */
function tr(words: Array<[string, number, number]>, duration: number) {
  return {
    words: words.map(([word, start, end]): TranscribedWord => ({ word, start, end })),
    duration,
  };
}

const starts = (a: { words: Array<[number, number]> }) => a.words.map(([s]) => s);

function expectMonotonic(a: { words: Array<[number, number]>; duration: number }) {
  let prev = 0;
  for (const [s, e] of a.words) {
    expect(s).toBeGreaterThanOrEqual(prev);
    expect(e).toBeGreaterThanOrEqual(s);
    expect(e).toBeLessThanOrEqual(a.duration);
    prev = s;
  }
}

describe('alignement mot à mot', () => {
  it('découpe et normalise comme l’app (ponctuation, accents, apostrophes)', () => {
    expect(sourceWords('  Hello,  my\nname — is Sam. ')).toEqual([
      'Hello,',
      'my',
      'name',
      '—',
      'is',
      'Sam.',
    ]);
    expect(normalizeToken('I’d')).toBe('id');
    expect(normalizeToken("I'd")).toBe('id');
    expect(normalizeToken('Élégant,')).toBe('elegant');
    expect(normalizeToken('«Ça')).toBe('ca');
    expect(normalizeToken('—')).toBe('');
    expect(matchScore('colour', 'color')).toBeGreaterThan(0);
    expect(matchScore('id', 'i')).toBeGreaterThan(0);
    expect(matchScore('the', 'cat')).toBe(0);
    expect(matchScore('', 'cat')).toBe(0);
  });

  it('reprend les temps des mots retrouvés malgré la ponctuation', () => {
    const a = alignWords(
      'Hello, my name is Sam.',
      tr(
        [
          ['Hello', 0.12, 0.5],
          ['my', 0.8, 0.95],
          ['name', 0.95, 1.2],
          ['is', 1.2, 1.32],
          ['Sam', 1.32, 1.7],
        ],
        2.1,
      ),
    );
    expect(a.matched).toBe(5);
    expect(a.duration).toBe(2.1);
    expect(a.words).toEqual([
      [0.12, 0.5],
      [0.8, 0.95],
      [0.95, 1.2],
      [1.2, 1.32],
      [1.32, 1.7],
    ]);
  });

  it("apparie ’ et ' et les contractions développées par la transcription", () => {
    const a = alignWords(
      'I’d like a coffee, it’s cold.',
      tr(
        [
          ['I', 0.1, 0.2],
          ['would', 0.2, 0.45],
          ['like', 0.45, 0.7],
          ['a', 0.7, 0.75],
          ['coffee', 0.75, 1.2],
          ["it's", 1.5, 1.7],
          ['cold', 1.7, 2.0],
        ],
        2.3,
      ),
    );
    expect(a.words).toHaveLength(6);
    expect(a.matched).toBe(6);
    expect(starts(a)).toEqual([0.1, 0.45, 0.7, 0.75, 1.5, 1.7]);
  });

  it('place un nombre écrit autrement dans le trou laissé par la transcription', () => {
    const a = alignWords(
      'I am 25 years old.',
      tr(
        [
          ['I', 0.1, 0.2],
          ['am', 0.2, 0.4],
          ['twenty', 0.4, 0.7],
          ['five', 0.7, 1.0],
          ['years', 1.0, 1.3],
          ['old', 1.3, 1.6],
        ],
        1.9,
      ),
    );
    expect(a.matched).toBe(4);
    // « 25 » occupe exactement « twenty five ».
    expect(a.words[2]).toEqual([0.4, 1.0]);
    expect(starts(a)).toEqual([0.1, 0.2, 0.4, 1.0, 1.3]);
  });

  it('interpole un mot manquant entre ses voisins et ignore les mots en trop', () => {
    const missing = alignWords(
      'This is really good.',
      tr(
        [
          ['This', 0.1, 0.3],
          ['is', 0.3, 0.5],
          ['good', 1.0, 1.3],
        ],
        1.5,
      ),
    );
    expect(missing.matched).toBe(3);
    expect(missing.words[2]![0]).toBe(0.5);
    expect(missing.words[2]![1]).toBe(1.0);
    expect(missing.words[3]).toEqual([1.0, 1.3]);

    const extra = alignWords(
      'Hello world.',
      tr(
        [
          ['Hello', 0.1, 0.4],
          ['uh', 0.4, 0.6],
          ['world', 0.7, 1.0],
        ],
        1.2,
      ),
    );
    expect(extra.words).toEqual([
      [0.1, 0.4],
      [0.7, 1.0],
    ]);
  });

  it('un mot répété ne saute pas par-dessus les autres', () => {
    const a = alignWords(
      'The cat and the dog.',
      tr(
        [
          ['cat', 0.5, 0.8],
          ['and', 0.8, 1.0],
          ['the', 1.0, 1.1],
          ['dog', 1.1, 1.5],
        ],
        1.8,
      ),
    );
    expect(a.matched).toBe(4);
    // Le premier « the », absent, est placé juste avant « cat » ; le second garde son temps.
    expect(a.words[0]![0]).toBeLessThan(0.5);
    expect(a.words[0]![1]).toBe(0.5);
    expect(a.words[3]).toEqual([1.0, 1.1]);
    expectMonotonic(a);
  });

  it('gère accents, tirets isolés et mots en bout de texte', () => {
    const a = alignWords(
      'Bonjour — ça va ? Très bien, merci.',
      tr(
        [
          ['Bonjour', 0.1, 0.5],
          ['ca', 0.9, 1.0],
          ['va', 1.0, 1.2],
          ['tres', 1.6, 1.8],
          ['bien', 1.8, 2.0],
        ],
        2.8,
      ),
    );
    expect(a.words).toHaveLength(8);
    expect(a.matched).toBe(5);
    expect(starts(a)).toEqual([0.1, 0.5, 0.9, 1.0, 1.2, 1.6, 1.8, 2.0]);
    // « merci. », non transcrit, prend un peu de temps après « bien », sans dépasser la fin.
    expect(a.words[7]![1]).toBeGreaterThan(2.0);
    expectMonotonic(a);
  });

  it('sans transcription exploitable, répartit le texte sur toute la durée', () => {
    const a = alignWords('One two three four.', tr([], 2));
    expect(a.matched).toBe(0);
    expect(a.words).toHaveLength(4);
    expect(a.words[0]![0]).toBe(0);
    expect(a.words[3]![1]).toBe(2);
    expectMonotonic(a);
  });

  it('borne et rend monotones des temps aberrants', () => {
    const a = alignWords(
      'a b c',
      tr(
        [
          ['a', -0.3, 0.2],
          ['b', 0.5, 0.4],
          ['c', 0.45, 9],
        ],
        1,
      ),
    );
    expect(a.words).toEqual([
      [0, 0.2],
      [0.5, 0.5],
      [0.5, 1],
    ]);
  });

  it('langue Whisper déduite de l’accent', () => {
    expect(whisperLanguage('en-US')).toBe('en');
    expect(whisperLanguage('FR-ca')).toBe('fr');
    expect(whisperLanguage('1x')).toBeUndefined();
  });
});

describe('service d’alignement (client OpenAI factice)', () => {
  it('demande whisper-1, verbose_json, horodatage par mot et la langue', async () => {
    const create = vi.fn(async () => ({
      text: 'Hello world',
      language: 'english',
      duration: 1.5,
      words: [
        { word: 'Hello', start: 0.1, end: 0.5 },
        { word: 'world', start: 0.6, end: 1.0 },
      ],
    }));
    const client = { audio: { transcriptions: { create } } } as unknown as OpenAI;
    const a = await createAligner(client).align(new Uint8Array([1, 2, 3]), 'Hello world!', 'en');
    expect(a).toEqual({
      words: [
        [0.1, 0.5],
        [0.6, 1.0],
      ],
      duration: 1.5,
      matched: 2,
    });
    const params = (create.mock.calls[0] as unknown as [Record<string, unknown>])[0];
    expect(params).toMatchObject({
      model: 'whisper-1',
      response_format: 'verbose_json',
      timestamp_granularities: ['word'],
      language: 'en',
    });
    expect(params.file).toBeDefined();
  });

  it('une panne amont devient une erreur propre', async () => {
    const client = {
      audio: {
        transcriptions: {
          create: async () => {
            throw new Error('boom');
          },
        },
      },
    } as unknown as OpenAI;
    const err = await createAligner(client)
      .align(new Uint8Array([1]), 'x')
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(UpstreamError);
    expect((err as UpstreamError).status).toBe(502);
  });
});

describe('limite de débit', () => {
  it('fenêtre glissante par identité', () => {
    let t = 0;
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: () => t });
    expect(rl.take('a')).toBe(true);
    expect(rl.take('a')).toBe(true);
    expect(rl.take('a')).toBe(false);
    expect(rl.take('b')).toBe(true);
    t = 1001;
    expect(rl.take('a')).toBe(true);
  });
});

describe('POST /tts/align', () => {
  const fakeTextAi = {} as TextAiService;
  const MP3 = new TextEncoder().encode('ID3fake-mp3');
  const fakeTts: TtsService = { synthesize: async () => MP3.slice().buffer as ArrayBuffer };
  const hello = { text: 'Hello, world.', language: 'anglais', accent: 'en-US', voice: 'female' };

  function setup(
    opts: {
      transcribe?: () => Promise<{ words: TranscribedWord[]; duration: number }>;
      limit?: number;
      aligner?: boolean;
      auth?: Parameters<typeof createApp>[0]['auth'];
      testAccounts?: Parameters<typeof createApp>[0]['testAccounts'];
    } = {},
  ) {
    const credits = createCredits({ dailyPerDevice: 10, dailyBudget: 1e4, monthlyBudget: 1e4 });
    const ttsStore: BlobStore = createMemoryBlobStore();
    const transcribe = vi.fn(
      opts.transcribe ??
        (async () => ({
          words: [
            { word: 'Hello', start: 0.12, end: 0.5 },
            { word: 'world', start: 0.7, end: 1.1 },
          ],
          duration: 1.4,
        })),
    );
    const create = vi.fn(async () => ({ text: '', language: 'en', ...(await transcribe()) }));
    const client = { audio: { transcriptions: { create } } } as unknown as OpenAI;
    const app = createApp({
      textAi: fakeTextAi,
      tts: fakeTts,
      credits,
      ttsStore,
      aligner: opts.aligner === false ? undefined : createAligner(client),
      alignHourlyLimit: opts.limit,
      auth: opts.auth,
      testAccounts: opts.testAccounts,
    });
    return { app, credits, ttsStore, create };
  }

  function post(app: ReturnType<typeof createApp>, path: string, body: unknown, headers = {}) {
    return app.request(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Device-Id': 'device-1234', ...headers },
      body: JSON.stringify(body),
    });
  }

  it('404 tant que le serveur n’a pas l’audio (l’app garde son estimation)', async () => {
    const { app, create } = setup();
    const r = await post(app, '/tts/align', hello);
    expect(r.status).toBe(404);
    expect((await r.json()).code).toBe('no_audio');
    expect(create).not.toHaveBeenCalled();
  });

  it('aligne l’audio de /tts une seule fois, sans crédit', async () => {
    const { app, credits, create } = setup();
    expect((await post(app, '/tts', hello)).status).toBe(200);
    const before = credits.status('device-1234').remaining;

    const r = await post(app, '/tts/align', { ...hello, audioSha256: audioDigest(MP3) });
    expect(r.status).toBe(200);
    expect(r.headers.get('x-cache')).toBe('miss');
    expect(await r.json()).toEqual({
      words: [
        [0.12, 0.5],
        [0.7, 1.1],
      ],
      duration: 1.4,
      matched: 2,
    });

    // Même texte à espaces près, autre appareil : resservi du cache.
    const r2 = await post(
      app,
      '/tts/align',
      { ...hello, text: ' Hello,\nworld. ' },
      { 'X-Device-Id': 'device-5678' },
    );
    expect(r2.status).toBe(200);
    expect(r2.headers.get('x-cache')).toBe('hit');
    expect(create).toHaveBeenCalledTimes(1);
    expect(credits.status('device-1234').remaining).toBe(before);
    expect(credits.usage().day).toBe(10 - before);
  });

  it('les audios épinglés de la bibliothèque sont alignés de la même façon', async () => {
    const { app, ttsStore } = setup();
    // Audio présent dans le cache (pré-synthèse au démarrage), jamais demandé par cet appareil.
    ttsStore.put(ttsCacheKey({ ...hello, voice: 'female' } as const), MP3);
    const r = await post(app, '/tts/align', hello);
    expect(r.status).toBe(200);
  });

  it('refuse un audio différent de celui du serveur', async () => {
    const { app, create } = setup();
    await post(app, '/tts', hello);
    const r = await post(app, '/tts/align', { ...hello, audioSha256: 'a'.repeat(64) });
    expect(r.status).toBe(404);
    expect((await r.json()).code).toBe('audio_mismatch');
    expect(create).not.toHaveBeenCalled();
    expect((await post(app, '/tts/align', { ...hello, audioSha256: 'zz' })).status).toBe(422);
  });

  it('limite les alignements calculés par heure (pas ceux resservis du cache)', async () => {
    const { app } = setup({ limit: 1 });
    const other = { ...hello, text: 'Second text.' };
    await post(app, '/tts', hello);
    await post(app, '/tts', other);
    expect((await post(app, '/tts/align', hello)).status).toBe(200);
    expect((await post(app, '/tts/align', hello)).status).toBe(200);
    const r = await post(app, '/tts/align', other);
    expect(r.status).toBe(429);
    expect((await r.json()).code).toBe('rate_limit');
  });

  it('une panne de transcription n’est pas mise en cache', async () => {
    let fail = true;
    const { app, create } = setup({
      transcribe: async () => {
        if (fail) throw new Error('boom');
        return { words: [], duration: 1 };
      },
    });
    await post(app, '/tts', hello);
    expect((await post(app, '/tts/align', hello)).status).toBe(502);
    fail = false;
    expect((await post(app, '/tts/align', hello)).status).toBe(200);
    expect(create).toHaveBeenCalledTimes(2);
  });

  it('exige l’identification, borne le corps, et 404 si désactivé', async () => {
    const authed = setup({
      auth: createClerkAuth({
        verify: async (token) => {
          if (token !== 'good') throw new Error('bad');
          return { sub: 'user_1' };
        },
      }),
    });
    expect((await post(authed.app, '/tts/align', hello)).status).toBe(401);
    const big = await post(authed.app, '/tts/align', {
      ...hello,
      text: 'x'.repeat(AI_BODY_LIMIT + 1),
    });
    expect(big.status).toBe(413);

    const off = setup({ aligner: false });
    await post(off.app, '/tts', hello);
    const r = await post(off.app, '/tts/align', hello);
    expect(r.status).toBe(404);
    expect((await r.json()).code).toBe('align_disabled');
  });

  it('un compte de test n’appelle pas OpenAI', async () => {
    const { app, ttsStore, create } = setup({
      auth: createClerkAuth({
        verify: async (token) => ({ sub: token, email: `${token}+clerk_test@x.io` }),
      }),
      testAccounts: createTestAccountPolicy({ reviewEmails: [] }),
    });
    ttsStore.put(ttsCacheKey({ ...hello, voice: 'female' } as const), MP3);
    const r = await post(app, '/tts/align', hello, { Authorization: 'Bearer bot' });
    expect(r.status).toBe(403);
    expect(create).not.toHaveBeenCalled();
  });
});
