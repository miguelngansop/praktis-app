import OpenAI from 'openai';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { OPENAI_LIMITS, openAiClient } from './openaiClient.js';
import { UpstreamError, createTextAi } from './textAi.js';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('clients OpenAI', () => {
  it('bornent le délai (pas les 10 min du SDK) et ne réessaient qu’une fois', () => {
    vi.stubEnv('OPENAI_API_KEY', 'sk-test-local');
    const text = openAiClient('text');
    expect(text.timeout).toBe(45_000);
    expect(text.maxRetries).toBe(1);
    expect(openAiClient('tts').timeout).toBe(45_000);
    const rt = openAiClient('realtime');
    // Sous les 15 s de l'app, essai compris : une clé signée trop tard serait payée pour rien.
    expect(rt.timeout * (rt.maxRetries + 1)).toBeLessThan(15_000);
    expect(OPENAI_LIMITS.text.maxRetries).toBe(1);
  });

  it('un appel trop long devient une erreur amont propre (crédits rendus par la route)', async () => {
    // Fetch local qui ne répond jamais : seul le délai du client peut l'interrompre.
    const hanging: typeof fetch = (_url, init) =>
      new Promise((_, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      });
    const client = new OpenAI({
      apiKey: 'sk-test-local',
      fetch: hanging,
      timeout: 30,
      maxRetries: 0,
    });
    const ai = createTextAi(client);
    const err = await ai
      .polishContext({ text: 'x', uiLanguage: 'fr', targetLanguage: 'en' })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(UpstreamError);
    expect((err as UpstreamError).status).toBe(502);
    expect((err as UpstreamError).message).toMatch(/trop lente/);
  });
});
