import { describe, expect, it } from 'vitest';

import { createAdminClient } from './client.js';
import { createHandlers } from './tools.js';

interface Call {
  method: string;
  url: string;
  body: Record<string, unknown> | undefined;
}

/** Faux proxy : répond selon la méthode et le chemin, garde la trace des appels. */
function fakeProxy(routes: Record<string, (c: Call) => [number, unknown]>) {
  const calls: Call[] = [];
  const fetchFn = (async (url: string, init: RequestInit) => {
    const call = {
      method: init.method ?? 'GET',
      url: String(url),
      body: init.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined,
    };
    calls.push(call);
    const path = new URL(call.url).pathname;
    const route = routes[`${call.method} ${path}`];
    const [status, payload] = route ? route(call) : [404, 'Not Found'];
    return new Response(typeof payload === 'string' ? payload : JSON.stringify(payload), {
      status,
    });
  }) as typeof fetch;
  const client = createAdminClient({ baseUrl: 'http://proxy.test/', token: 'secret', fetchFn });
  return {
    calls,
    handlers: createHandlers(
      () => client,
      () => '2026-09-24',
    ),
  };
}

const existing = {
  id: 'en-meet-hello',
  level: 'A1',
  theme: 'meet',
  accent: 'en-GB',
  title: 'Dire bonjour',
  situation: 'Tu salues quelqu’un.',
  text: 'Hi there! Good morning.',
  translation: 'Salut ! Bonjour.',
  publishedAt: '2026-09-01',
  status: 'published',
  position: 0,
  updatedAt: '2026-09-01T00:00:00Z',
};
const list: [number, unknown] = [200, { version: 3, items: [existing] }];
const saved = (c: Call): [number, unknown] => [
  200,
  {
    action: 'create',
    version: 4,
    dryRun: c.url.includes('dryRun=1'),
    item: { ...c.body, id: 'en-out-coffee', status: c.body?.status ?? 'published', position: 1 },
    audio: null,
  },
];
const coffee = {
  id: 'en-out-coffee',
  level: 'A1' as const,
  theme: 'out' as const,
  title: 'Commander un café',
  situation: 'Tu commandes un café.',
  text: 'Can I have a coffee, please?',
  translation: 'Je peux avoir un café, s’il vous plaît ?',
};

describe('outils MCP de la bibliothèque', () => {
  it('un nouveau texte part en brouillon, avec l’accent par défaut et la date du jour', async () => {
    const { calls, handlers } = fakeProxy({
      'GET /admin/library/en': () => list,
      'PUT /admin/library/en/items/en-out-coffee': saved,
    });
    const r = await handlers.save({ item: coffee });
    expect(r.isError).toBeUndefined();
    const put = calls.find((c) => c.method === 'PUT')!;
    expect(put.url).toBe('http://proxy.test/admin/library/en/items/en-out-coffee');
    expect(put.body).toMatchObject({ status: 'draft', accent: 'en-US', publishedAt: '2026-09-24' });
    expect(put.body).not.toHaveProperty('id');
    expect(r.content[0]).toMatchObject({ text: expect.stringContaining('brouillon') });
  });

  it('une modification garde la date, l’accent et le statut existants', async () => {
    const { calls, handlers } = fakeProxy({
      'GET /admin/library/en': () => list,
      'PUT /admin/library/en/items/en-meet-hello': saved,
    });
    const {
      publishedAt: _p,
      accent: _a,
      status: _s,
      position: _pos,
      updatedAt: _u,
      ...content
    } = existing;
    await handlers.save({
      item: { ...content, level: 'A1', theme: 'meet', title: 'Saluer le matin' },
    });
    const put = calls.find((c) => c.method === 'PUT')!;
    expect(put.body).toMatchObject({ publishedAt: '2026-09-01', accent: 'en-GB' });
    expect(put.body).not.toHaveProperty('status');
  });

  it('check passe en dryRun ; les problèmes du proxy reviennent un par ligne', async () => {
    const { calls, handlers } = fakeProxy({
      'GET /admin/library/en': () => list,
      'PUT /admin/library/en/items/en-out-coffee': (c) =>
        c.url.includes('dryRun=1')
          ? [
              422,
              {
                error: 'Contenu invalide',
                issues: ['text: trou à remplir', 'keyPhrase: absente du texte'],
              },
            ]
          : [500, {}],
    });
    const r = await handlers.check({ item: coffee });
    expect(calls.at(-1)!.url).toContain('?dryRun=1');
    expect(r.isError).toBe(true);
    expect(r.content[0]).toMatchObject({
      text: 'Contenu invalide\n- text: trou à remplir\n- keyPhrase: absente du texte',
    });
  });

  it('messages utiles : jeton refusé, édition inactive, proxy injoignable, id sans langue', async () => {
    const denied = fakeProxy({ 'GET /admin/library/en': () => [401, { error: 'Jeton invalide' }] });
    expect((await denied.handlers.list({ language: 'en' })).content[0]).toMatchObject({
      text: expect.stringContaining('PRAKTIS_ADMIN_TOKEN'),
    });

    const inactive = fakeProxy({});
    expect((await inactive.handlers.list({ language: 'en' })).content[0]).toMatchObject({
      text: expect.stringContaining('DATABASE_URL et ADMIN_TOKEN'),
    });

    const down = createHandlers(() =>
      createAdminClient({
        baseUrl: 'http://proxy.test',
        token: 't',
        fetchFn: (async () => {
          throw new Error('ECONNREFUSED');
        }) as typeof fetch,
      }),
    );
    expect((await down.list({ language: 'en' })).content[0]).toMatchObject({
      text: expect.stringContaining('Proxy injoignable (http://proxy.test)'),
    });

    const { handlers } = fakeProxy({});
    const bad = await handlers.get({ id: 'coffee' });
    expect(bad.isError).toBe(true);
  });

  it('liste lisible : position, statut, durée estimée', async () => {
    const { handlers } = fakeProxy({
      'GET /admin/library/en': () => [
        200,
        {
          version: 3,
          items: [existing, { ...existing, id: 'en-x-draft', status: 'draft', position: 1 }],
        },
      ],
    });
    const r = await handlers.list({ language: 'en' });
    expect(r.content[0]).toMatchObject({
      text: expect.stringMatching(
        /v3 — 1 publiés, 1 brouillons\n 0\. en-meet-hello .*\n 1\. \[brouillon\] en-x-draft/,
      ),
    });
  });
});
