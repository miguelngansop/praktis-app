import { createHttpAiClient } from './httpClient';
import { createMockAiClient, estimateSeconds } from './mockClient';
import { refreshCredits, resetTimeLabel, useCredits } from './credits';
import { AiError } from './types';
import { t } from '@/i18n';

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

  it('ne retente pas un 403/404 (même réponse assurée)', async () => {
    const fetchFn = jest
      .fn()
      .mockImplementation(() => Promise.resolve(new Response('{}', { status: 403 })));
    const ai = createHttpAiClient({
      baseUrl: 'https://p.test',
      deviceId: 'd',
      appVersion: '1',
      fetchFn,
    });
    await expect(
      ai.generateModel({ context: 'c', targetLanguage: 'en', accent: 'en-US' }),
    ).rejects.toMatchObject({ code: 'server', status: 403 });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('compte de test refusé (403 test_account) → code « account », sans retry', async () => {
    const fetchFn = jest.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(JSON.stringify({ error: 'compte de test', code: 'test_account' }), {
          status: 403,
        }),
      ),
    );
    const ai = createHttpAiClient({
      baseUrl: 'https://p.test',
      deviceId: 'd',
      appVersion: '1',
      getToken: async () => 'jwt',
      fetchFn,
    });
    await expect(
      ai.generateModel({ context: 'c', targetLanguage: 'en', accent: 'en-US' }),
    ).rejects.toMatchObject({ code: 'account', status: 403 });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(t('create.aiError_account')).toMatch(/compte de test/);
  });

  it('retente une erreur réseau après une pause de 500 à 1000 ms', async () => {
    jest.useFakeTimers();
    try {
      const fetchFn = jest
        .fn()
        .mockImplementationOnce(() => Promise.reject(new TypeError('Network request failed')))
        .mockImplementationOnce(() => ok({ context: 'ok' }));
      const ai = createHttpAiClient({
        baseUrl: 'https://p.test',
        deviceId: 'd',
        appVersion: '1',
        fetchFn,
      });
      const p = ai.polishContext({ text: 'x', uiLanguage: 'fr', targetLanguage: 'en' });
      await jest.advanceTimersByTimeAsync(499);
      expect(fetchFn).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(501);
      await expect(p).resolves.toEqual({ context: 'ok' });
      expect(fetchFn).toHaveBeenCalledTimes(2);
    } finally {
      jest.useRealTimers();
    }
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
    // Pas de retry après timeout : l'appel amont continue et serait facturé deux fois.
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('lit le solde de crédits dans les en-têtes et mappe le plafond global', async () => {
    useCredits.setState({ credits: null });
    const headers = {
      'X-Credits-Remaining': '37',
      'X-Credits-Total': '60',
      'X-Credits-Reset': '2026-09-14T00:00:00.000Z',
    };
    const fetchFn = jest
      .fn()
      .mockImplementationOnce(() =>
        Promise.resolve(new Response(JSON.stringify({ context: 'ok' }), { status: 200, headers })),
      )
      .mockImplementationOnce(() =>
        Promise.resolve(
          new Response(JSON.stringify({ error: 'limite', code: 'budget' }), {
            status: 503,
            headers,
          }),
        ),
      );
    const ai = createHttpAiClient({
      baseUrl: 'https://p.test',
      deviceId: 'd',
      appVersion: '1',
      fetchFn,
    });
    await ai.polishContext({ text: 'x', uiLanguage: 'fr', targetLanguage: 'en' });
    expect(useCredits.getState().credits).toMatchObject({ remaining: 37, total: 60 });
    await expect(
      ai.polishContext({ text: 'y', uiLanguage: 'fr', targetLanguage: 'en' }),
    ).rejects.toMatchObject({ code: 'budget' });
    // 503 « budget » n'est pas retenté.
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
});

describe('http client avec compte', () => {
  it('joint le jeton de session ; 401 → un essai avec un jeton frais, puis erreur « auth »', async () => {
    const unauthorized = () =>
      Promise.resolve(
        new Response(JSON.stringify({ error: 'Connexion requise', code: 'auth' }), {
          status: 401,
        }),
      );
    const fetchFn = jest
      .fn()
      .mockImplementationOnce(() =>
        Promise.resolve(new Response(JSON.stringify({ context: 'ok' }), { status: 200 })),
      )
      .mockImplementationOnce(unauthorized)
      .mockImplementationOnce(unauthorized);
    const getToken = jest.fn(async (o?: { skipCache?: boolean }) =>
      o?.skipCache ? 'jwt-2' : 'jwt-1',
    );
    const ai = createHttpAiClient({
      baseUrl: 'https://p.test',
      deviceId: 'd',
      appVersion: '1',
      getToken,
      fetchFn,
    });
    await ai.polishContext({ text: 'x', uiLanguage: 'fr', targetLanguage: 'en' });
    const [, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer jwt-1');
    await expect(
      ai.polishContext({ text: 'y', uiLanguage: 'fr', targetLanguage: 'en' }),
    ).rejects.toMatchObject({ code: 'auth' });
    expect(fetchFn).toHaveBeenCalledTimes(3);
    const [, retry] = fetchFn.mock.calls[2] as [string, RequestInit];
    expect((retry.headers as Record<string, string>).Authorization).toBe('Bearer jwt-2');
    expect(getToken).toHaveBeenLastCalledWith({ skipCache: true });
  });

  it('401 puis succès avec le jeton frais', async () => {
    const fetchFn = jest
      .fn()
      .mockImplementationOnce(() => Promise.resolve(new Response('{}', { status: 401 })))
      .mockImplementationOnce(() =>
        Promise.resolve(new Response(JSON.stringify({ context: 'ok' }), { status: 200 })),
      );
    const ai = createHttpAiClient({
      baseUrl: 'https://p.test',
      deviceId: 'd',
      appVersion: '1',
      getToken: async (o) => (o?.skipCache ? 'neuf' : 'perime'),
      fetchFn,
    });
    await expect(
      ai.polishContext({ text: 'x', uiLanguage: 'fr', targetLanguage: 'en' }),
    ).resolves.toEqual({ context: 'ok' });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('jeton introuvable alors qu’une session existe → erreur réseau, rien n’est envoyé', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchFn = jest.fn();
    const ai = createHttpAiClient({
      baseUrl: 'https://p.test',
      deviceId: 'd',
      appVersion: '1',
      getToken: async () => {
        throw new Error('hors ligne');
      },
      fetchFn,
    });
    await expect(
      ai.polishContext({ text: 'x', uiLanguage: 'fr', targetLanguage: 'en' }),
    ).rejects.toMatchObject({ code: 'network' });
    expect(fetchFn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('sans jeton, aucun en-tête Authorization', async () => {
    const fetchFn = jest
      .fn()
      .mockImplementation(() =>
        Promise.resolve(new Response(JSON.stringify({ context: 'ok' }), { status: 200 })),
      );
    const ai = createHttpAiClient({
      baseUrl: 'https://p.test',
      deviceId: 'd',
      appVersion: '1',
      getToken: async () => null,
      fetchFn,
    });
    await ai.polishContext({ text: 'x', uiLanguage: 'fr', targetLanguage: 'en' });
    const [, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it('refreshCredits lit le plan et force la relecture après un achat', async () => {
    const fetchFn = jest.fn().mockImplementation(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            remaining: 290,
            total: 300,
            resetAt: '2026-09-19T00:00:00Z',
            plan: 'pro',
          }),
          { status: 200 },
        ),
      ),
    );
    const state = await refreshCredits({
      baseUrl: 'https://p.test',
      deviceId: 'd',
      getToken: async () => 'jwt',
      fresh: true,
      fetchFn,
    });
    expect(state).toMatchObject({ remaining: 290, total: 300, plan: 'pro' });
    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://p.test/credits?refresh=1');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer jwt');
  });
});

describe('crédits', () => {
  it('refreshCredits interroge GET /credits et resetTimeLabel formate l’heure locale', async () => {
    const fetchFn = jest
      .fn()
      .mockImplementation(() =>
        Promise.resolve(
          new Response(
            JSON.stringify({ remaining: 5, total: 60, resetAt: '2026-09-14T00:00:00.000Z' }),
            { status: 200 },
          ),
        ),
      );
    const state = await refreshCredits({ baseUrl: 'https://p.test/', deviceId: 'dev', fetchFn });
    expect(state).toMatchObject({ remaining: 5, total: 60 });
    expect(fetchFn.mock.calls[0]?.[0]).toBe('https://p.test/credits');
    expect(resetTimeLabel('2026-09-14T00:00:00.000Z')).toMatch(/^\d{2}:\d{2}$/);
    expect(resetTimeLabel('nope')).toBeNull();
  });
});
