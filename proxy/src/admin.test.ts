import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createApp } from './app.js';
import { createMemoryBlobStore, type BlobStore } from './blobStore.js';
import { createCredits } from './credits.js';
import { bus, fileOf, hello } from './db/fixtures.js';
import { createDbLibrary, seedLibrary } from './db/library.js';
import { createTestDb } from './db/testDb.js';
import { libraryTtsInput, parseLibrary } from './library.js';
import { UpstreamError, type TextAiService } from './textAi.js';
import { ttsCacheKey, type TtsService } from './tts.js';

const TOKEN = 't'.repeat(40);
const auth = { Authorization: `Bearer ${TOKEN}` };
const json = { 'Content-Type': 'application/json', ...auth };

const noTextAi: TextAiService = {
  polishContext: async () => {
    throw new UpstreamError(502, 'non');
  },
  generateModel: async () => {
    throw new UpstreamError(502, 'non');
  },
  modifyModel: async () => {
    throw new UpstreamError(502, 'non');
  },
};

let close: () => Promise<void>;
let app: ReturnType<typeof createApp>;
let store: BlobStore;
let synthesized: number;

beforeEach(async () => {
  const t = await createTestDb();
  close = t.close;
  await seedLibrary(t.db, [parseLibrary(fileOf([hello]))]);
  const library = createDbLibrary(t.db);
  synthesized = 0;
  const tts: TtsService = {
    synthesize: async () => {
      synthesized += 1;
      return new TextEncoder().encode('ID3fake-mp3').buffer as ArrayBuffer;
    },
  };
  store = createMemoryBlobStore();
  app = createApp({
    textAi: noTextAi,
    tts,
    credits: createCredits({ dailyPerDevice: 10, dailyBudget: 100, monthlyBudget: 100 }),
    ttsStore: store,
    libraries: library,
    admin: { library, token: TOKEN },
  });
});
afterEach(async () => {
  await close();
});

const put = (id: string, body: object, query = '') =>
  app.request(`/admin/library/en/items/${id}${query}`, {
    method: 'PUT',
    headers: json,
    body: JSON.stringify(body),
  });
const { id: _id, ...busBody } = bus;

describe('/admin/library', () => {
  it('refuse sans jeton ou avec un mauvais jeton ; n’existe pas sans configuration', async () => {
    expect((await app.request('/admin/library/en')).status).toBe(401);
    const wrong = { Authorization: `Bearer ${'x'.repeat(40)}` };
    expect((await app.request('/admin/library/en', { headers: wrong })).status).toBe(401);
    expect((await app.request('/admin/library/en', { headers: auth })).status).toBe(200);

    const bare = createApp({
      textAi: noTextAi,
      tts: { synthesize: async () => new ArrayBuffer(0) },
      credits: createCredits({ dailyPerDevice: 1, dailyBudget: 1, monthlyBudget: 1 }),
      ttsStore: createMemoryBlobStore(),
    });
    expect((await bare.request('/admin/library/en', { headers: auth })).status).toBe(404);
  });

  it('publie un texte : servi aussitôt, nouvel ETag, deux voix prêtes et gratuites', async () => {
    const before = await app.request('/library?lang=en');
    const etag = before.headers.get('etag')!;

    const res = await put('en-travel-bus', busBody);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { action: string; version: number; audio: object };
    expect(body).toMatchObject({
      action: 'create',
      version: 2,
      audio: { female: 'synthesized', male: 'synthesized' },
    });
    expect(synthesized).toBe(2);
    expect(store.get(ttsCacheKey(libraryTtsInput(bus, 'male', 'en')))).not.toBeNull();

    // L'app qui avait l'ancien catalogue reçoit le nouveau, pas un 304.
    const after = await app.request('/library?lang=en', { headers: { 'If-None-Match': etag } });
    expect(after.status).toBe(200);
    const catalog = (await after.json()) as { items: { id: string }[] };
    expect(catalog.items.map((i) => i.id)).toEqual(['en-meet-hello', 'en-travel-bus']);

    // Republier le même texte ne resynthétise rien.
    await put('en-travel-bus', { ...busBody, title: 'Prendre le bus en ville' });
    expect(synthesized).toBe(2);
  });

  it('422 avec la liste des problèmes ; dryRun ne publie rien et ne synthétise rien', async () => {
    const bad = await put('en-travel-bus', { ...busBody, level: 'C9', keyPhrase: 'absent' });
    expect(bad.status).toBe(422);
    const { issues } = (await bad.json()) as { issues: string[] };
    expect(issues.some((i) => i.startsWith('level'))).toBe(true);

    const dry = await put('en-travel-bus', busBody, '?dryRun=1');
    expect(await dry.json()).toMatchObject({ dryRun: true, audio: null });
    expect(synthesized).toBe(0);
    const list = (await (await app.request('/admin/library/en', { headers: auth })).json()) as {
      version: number;
      items: unknown[];
    };
    expect(list).toMatchObject({ version: 1 });
    expect(list.items).toHaveLength(1);
  });

  it('supprime, liste les révisions, annule, exporte', async () => {
    await put('en-travel-bus', busBody);
    const del = await app.request('/admin/library/en/items/en-meet-hello', {
      method: 'DELETE',
      headers: auth,
    });
    expect(del.status).toBe(200);
    const again = await app.request('/admin/library/en/items/en-meet-hello', {
      method: 'DELETE',
      headers: auth,
    });
    expect(again.status).toBe(404);

    const revs = (await (
      await app.request('/admin/library/en/revisions?item=en-meet-hello', { headers: auth })
    ).json()) as { id: number; action: string }[];
    expect(revs.map((r) => r.action)).toEqual(['delete', 'create']);

    const undo = await app.request(`/admin/library/revisions/${revs[0]!.id}/revert`, {
      method: 'POST',
      headers: auth,
    });
    expect(await undo.json()).toMatchObject({ action: 'create', audio: { female: 'synthesized' } });

    const file = (await (
      await app.request('/admin/library/en/export', { headers: auth })
    ).json()) as { items: { id: string }[] };
    expect(file.items.map((i) => i.id)).toEqual(['en-meet-hello', 'en-travel-bus']);
    expect(() => parseLibrary(file)).not.toThrow();
  });

  it('réordonne', async () => {
    await put('en-travel-bus', busBody);
    const res = await app.request('/admin/library/en/order', {
      method: 'PUT',
      headers: json,
      body: JSON.stringify({ ids: ['en-travel-bus'] }),
    });
    expect(await res.json()).toEqual({ version: 3 });
    const catalog = (await (await app.request('/library?lang=en')).json()) as {
      items: { id: string }[];
    };
    expect(catalog.items.map((i) => i.id)).toEqual(['en-travel-bus', 'en-meet-hello']);
  });
});
