import { createHttpAiClient } from './httpClient';
import { createMockAiClient, estimateSeconds } from './mockClient';
import { AiError } from './types';

describe('mock client', () => {
  it('génère puis modifie un modèle de façon déterministe', async () => {
    const ai = createMockAiClient(0);
    const p = await ai.polishContext({ text: 'un pitch', uiLanguage: 'fr', targetLanguage: 'en' });
    expect(p.context).toMatch(/Pitch de 30 secondes/);
    const g = await ai.generateModel({
      context: 'Pitch investisseur',
      targetLanguage: 'en',
      accent: 'en-US',
    });
    expect(g.kind).toBe('pitch');
    expect(g.kicker).toBe('Pitch · EN');
    expect(g.estimatedSeconds).toBeGreaterThan(5);
    const m = await ai.modifyModel({
      text: g.text,
      instruction: 'Plus court',
      targetLanguage: 'en',
      accent: 'en-US',
    });
    expect(m.text.length).toBeLessThan(g.text.length);
    expect(m.changeSummary).toBe('Plus court');
  });
  it('estimateSeconds ≈ 2,5 mots/s', () => {
    expect(estimateSeconds('a '.repeat(75))).toBe(30);
    expect(estimateSeconds('court')).toBe(5);
  });
});

describe('http client', () => {
  const ok = (body: unknown) =>
    Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));

  it('envoie les en-têtes et parse la réponse', async () => {
    const fetchFn = jest.fn().mockImplementation(() => ok({ context: 'ok' }));
    const ai = createHttpAiClient({
      baseUrl: 'https://p.test/',
      deviceId: 'dev',
      appVersion: '0.1.0',
      fetchFn,
    });
    await expect(
      ai.polishContext({ text: 'x', uiLanguage: 'fr', targetLanguage: 'en' }),
    ).resolves.toEqual({ context: 'ok' });
    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://p.test/polish-context');
    expect((init.headers as Record<string, string>)['X-Device-Id']).toBe('dev');
  });

  it('retente une fois sur erreur serveur puis réussit', async () => {
    const fetchFn = jest
      .fn()
      .mockImplementationOnce(() => Promise.resolve(new Response('boom', { status: 500 })))
      .mockImplementationOnce(() => ok({ text: 't', estimatedSeconds: 10, changeSummary: 's' }));
    const ai = createHttpAiClient({
      baseUrl: 'https://p.test',
      deviceId: 'd',
      appVersion: '1',
      fetchFn,
    });
    await expect(
      ai.modifyModel({ text: 'a', instruction: 'b', targetLanguage: 'en', accent: 'en-US' }),
    ).resolves.toMatchObject({ text: 't' });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('mappe 429 en quota sans retry', async () => {
    const fetchFn = jest
      .fn()
      .mockImplementation(() =>
        Promise.resolve(new Response(JSON.stringify({ error: 'quota' }), { status: 429 })),
      );
    const ai = createHttpAiClient({
      baseUrl: 'https://p.test',
      deviceId: 'd',
      appVersion: '1',
      fetchFn,
    });
    await expect(
      ai.generateModel({ context: 'c', targetLanguage: 'en', accent: 'en-US' }),
    ).rejects.toMatchObject({ code: 'quota' });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('mappe un timeout', async () => {
    const fetchFn = jest
      .fn()
      .mockImplementation(
        (_u: string, init: RequestInit) =>
          new Promise((_r, rej) =>
            init.signal?.addEventListener('abort', () =>
              rej(Object.assign(new Error('aborted'), { name: 'AbortError' })),
            ),
          ),
      );
    const ai = createHttpAiClient({
      baseUrl: 'https://p.test',
      deviceId: 'd',
      appVersion: '1',
      fetchFn,
      timeoutMs: 5,
    });
    await expect(
      ai.generateModel({ context: 'c', targetLanguage: 'en', accent: 'en-US' }),
    ).rejects.toBeInstanceOf(AiError);
  });
});
