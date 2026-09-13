import { describe, expect, it } from 'vitest';

import { createApp } from './app.js';
import { UpstreamError, type ClaudeService } from './claude.js';
import { estimateSeconds } from './prompts/index.js';
import { createRateLimiter } from './rateLimit.js';
import { generateModelOutput } from './schemas.js';
import { buildInstructions, type TtsService } from './tts.js';

const fakeClaude: ClaudeService = {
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

describe('proxy', () => {
  const app = createApp({ claude: fakeClaude, tts: fakeTts, limiter: createRateLimiter(2) });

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

  it('relaie une génération et applique le quota', async () => {
    const r1 = await post(app, '/generate-model', {
      context: 'pitch',
      targetLanguage: 'en',
      accent: 'en-US',
    });
    expect(r1.status).toBe(200);
    expect(generateModelOutput.parse(await r1.json()).kind).toBe('pitch');
    const r2 = await post(app, '/polish-context', {
      text: 'x',
      uiLanguage: 'fr',
      targetLanguage: 'en',
    });
    expect(r2.status).toBe(200);
    const r3 = await post(app, '/polish-context', {
      text: 'x',
      uiLanguage: 'fr',
      targetLanguage: 'en',
    });
    expect(r3.status).toBe(429);
  });

  it('mappe une erreur amont', async () => {
    const fresh = createApp({ claude: fakeClaude, tts: fakeTts, limiter: createRateLimiter(10) });
    const r = await post(fresh, '/modify-model', {
      text: 'a',
      instruction: 'b',
      targetLanguage: 'en',
      accent: 'en-US',
    });
    expect(r.status).toBe(502);
  });
});

describe('tts', () => {
  const app = createApp({ claude: fakeClaude, tts: fakeTts, limiter: createRateLimiter(10) });

  it('renvoie un MP3 binaire', async () => {
    const r = await post(app, '/tts', {
      text: 'Hello.',
      language: 'anglais',
      accent: 'en-US',
      voice: 'female',
    });
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('audio/mpeg');
    expect(new TextDecoder().decode(await r.arrayBuffer())).toBe('ID3fake-mp3');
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

describe('rate limiter', () => {
  it('se réinitialise le jour suivant', () => {
    let t = Date.UTC(2026, 8, 12, 10);
    const rl = createRateLimiter(1, () => t);
    expect(rl.take('d')).toBe(true);
    expect(rl.take('d')).toBe(false);
    t += 24 * 3600 * 1000;
    expect(rl.take('d')).toBe(true);
    expect(rl.remaining('d')).toBe(0);
  });
});

describe('prompts', () => {
  it('estimateSeconds ≈ 2,5 mots/s', () => {
    expect(estimateSeconds('mot '.repeat(50))).toBe(20);
  });
});
