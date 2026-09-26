import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import { createApp } from './app.js';
import { createMemoryBlobStore } from './blobStore.js';
import { createCredits } from './credits.js';
import {
  createStaticLibrary,
  libraryTtsInput,
  loadLibraries,
  parseLibrary,
  warmLibraryAudio,
} from './library.js';
import { UpstreamError, type TextAiService } from './textAi.js';
import { ttsCacheKey, type TtsService } from './tts.js';

const CONTENT_DIR = join(process.cwd(), 'content', 'library');

const item = {
  id: 'en-test-hello',
  level: 'A1' as const,
  theme: 'meet' as const,
  accent: 'en-US',
  title: 'Dire bonjour',
  situation: 'Tu salues quelqu’un que tu croises tous les jours.',
  text: 'Hi there! Good morning. How are you doing today? I hope you have a really good day. See you tomorrow, same time, same place. Take care!',
  translation:
    'Salut ! Bonjour. Comment ça va aujourd’hui ? J’espère que tu passes une très bonne journée. À demain, même heure, même endroit. Prends soin de toi !',
  keyPhrase: 'How are you doing',
  publishedAt: '2026-09-20',
};
const file = { language: 'en', version: 1, items: [item] };

const fakeTts: TtsService = {
  synthesize: async () => new TextEncoder().encode('ID3fake-mp3').buffer as ArrayBuffer,
};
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

describe('bibliothèque : contenu', () => {
  it('le catalogue publié dans le dépôt est valide', () => {
    const libs = loadLibraries(CONTENT_DIR);
    const en = libs.get('en');
    expect(en).toBeDefined();
    expect(en!.items.length).toBeGreaterThanOrEqual(5);
    for (const i of en!.items) expect(i.seconds).toBeGreaterThan(0);
  });

  it('un fichier cassé arrête le démarrage, sauf si on le tolère', () => {
    const dir = mkdtempSync(join(tmpdir(), 'praktis-lib-'));
    writeFileSync(join(dir, 'en.json'), JSON.stringify(file));
    writeFileSync(join(dir, 'fr.json'), '{ pas du json');
    // Par défaut (sans base) : ces fichiers sont ce qui est servi, une erreur doit tout arrêter.
    expect(() => loadLibraries(dir)).toThrow();
    // Avec la base : le fichier fautif est signalé et ignoré, le reste est chargé.
    const seen: string[] = [];
    const out = loadLibraries(dir, { onError: (name) => seen.push(name) });
    expect(seen).toEqual(['fr.json']);
    expect([...out.keys()]).toEqual(['en']);
    rmSync(dir, { recursive: true, force: true });
  });

  it('calcule la durée et une empreinte stable', () => {
    const a = parseLibrary(file);
    const b = parseLibrary(JSON.parse(JSON.stringify(file)));
    expect(a.items[0]!.seconds).toBeGreaterThanOrEqual(10);
    expect(a.etag).toBe(b.etag);
    expect(parseLibrary({ ...file, version: 2 }).etag).not.toBe(a.etag);
  });

  it('refuse un trou à remplir, une expression clé absente, une durée hors niveau', () => {
    expect(() =>
      parseLibrary({ ...file, items: [{ ...item, text: `${item.text} My name is [name].` }] }),
    ).toThrow(/trou à remplir/);
    expect(() => parseLibrary({ ...file, items: [{ ...item, keyPhrase: 'Bonjour' }] })).toThrow(
      /absente du texte/,
    );
    expect(() =>
      parseLibrary({ ...file, items: [{ ...item, text: 'Hi there, good morning to you!' }] }),
    ).toThrow(/hors des bornes A1/);
    expect(() => parseLibrary({ ...file, items: [item, item] })).toThrow(/doublon/);
  });
});

describe('bibliothèque : route et voix', () => {
  function app(catalogs = new Map([['en', parseLibrary(file)]])) {
    const credits = createCredits({ dailyPerDevice: 10, dailyBudget: 100, monthlyBudget: 100 });
    const store = createMemoryBlobStore();
    const libraries = createStaticLibrary(catalogs);
    return {
      app: createApp({ textAi: noTextAi, tts: fakeTts, credits, ttsStore: store, libraries }),
      store,
      credits,
    };
  }

  it('sert le catalogue sans identification, avec ETag et 304', async () => {
    const { app: a } = app();
    const res = await a.request('/library?lang=en');
    expect(res.status).toBe(200);
    const etag = res.headers.get('etag')!;
    expect(etag).toMatch(/^".+"$/);
    const body = (await res.json()) as { version: number; items: { seconds: number }[] };
    expect(body.version).toBe(1);
    expect(body.items[0]!.seconds).toBeGreaterThan(0);

    const again = await a.request('/library?lang=en', { headers: { 'If-None-Match': etag } });
    expect(again.status).toBe(304);
    expect((await a.request('/library?lang=xx')).status).toBe(404);
  });

  it('pré-synthétise les deux voix, les épingle, et /tts les sert sans crédit', async () => {
    const libraries = new Map([['en', parseLibrary(file)]]);
    const { app: a, store, credits } = app(libraries);
    const catalogs = [...libraries.values()];
    const r = await warmLibraryAudio({ catalogs, tts: fakeTts, store });
    expect(r).toEqual({ synthesized: 2, pinned: 2 });
    // Un second passage ne resynthétise rien.
    expect(await warmLibraryAudio({ catalogs, tts: fakeTts, store })).toEqual({
      synthesized: 0,
      pinned: 2,
    });

    const res = await a.request('/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Device-Id': 'device-1234' },
      body: JSON.stringify(libraryTtsInput(libraries.get('en')!.items[0]!, 'female', 'en')),
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('x-cache')).toBe('hit');
    expect(credits.status('device-1234', 'free').remaining).toBe(10);
  });

  it('une entrée épinglée survit à l’éviction', () => {
    const store = createMemoryBlobStore(30);
    const lib = parseLibrary(file);
    const key = ttsCacheKey(libraryTtsInput(lib.items[0]!, 'male', 'en'));
    store.put(key, new Uint8Array(20));
    store.pin(key);
    store.put('autre-1', new Uint8Array(20));
    store.put('autre-2', new Uint8Array(20));
    expect(store.get(key)).not.toBeNull();
    expect(store.get('autre-1')).toBeNull();
  });
});
