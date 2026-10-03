import { createHash } from 'node:crypto';

import type { TimingsClient, WordTimings } from '@/ai/timings';

import { __files, File, Paths } from './memoryFs.mock';
import { estimateWordSpans, wordIndexAtSpans, wordIndexAtTime } from './text';
import {
  audioFileSha256,
  ensureTtsAudio,
  ensureTtsTimings,
  readTtsTimings,
  ttsTimingsPath,
} from './ttsCache';

jest.mock('expo-file-system', () => jest.requireActual('@/audio/memoryFs.mock'));
jest.mock('expo-crypto', () => ({
  ...jest.requireActual('expo-crypto'),
  digest: jest.requireActual('@/audio/memoryFs.mock').sha256Digest,
}));

describe('estimation des temps des mots (repli)', () => {
  it('silence d’attaque, mots longs plus longs, ramenée à la durée de l’audio', () => {
    const spans = estimateWordSpans('I extraordinarily like it', 4);
    expect(spans).toHaveLength(4);
    expect(spans[0]![0]).toBeCloseTo(0.12);
    const len = (i: number) => spans[i]![1] - spans[i]![0];
    expect(len(1)).toBeGreaterThan(3 * len(0));
    expect(spans[3]![1]).toBeLessThanOrEqual(4);
    expect(spans[3]![1]).toBeGreaterThan(3.8);
    for (let i = 1; i < spans.length; i++)
      expect(spans[i]![0]).toBeGreaterThanOrEqual(spans[i - 1]![1]);
  });

  it('marque une pause après la ponctuation, plus longue en fin de phrase', () => {
    const plain = estimateWordSpans('one two three four five', 5);
    const comma = estimateWordSpans('one two, three four five', 5);
    const stop = estimateWordSpans('one two. three four five', 5);
    const gap = (s: typeof plain) => s[2]![0] - s[1]![1];
    expect(gap(plain)).toBe(0);
    expect(gap(comma)).toBeGreaterThan(0);
    expect(gap(stop)).toBeGreaterThan(gap(comma));
    // Le mot suivant la pause commence plus tard qu'en répartition uniforme.
    expect(stop[2]![0]).toBeGreaterThan(plain[2]![0]);
    // Un tiret isolé ne se prononce pas : durée nulle, suivi d'une courte pause.
    const dash = estimateWordSpans('Bonjour — ça va', 3);
    expect(dash[1]![1]).toBeCloseTo(dash[1]![0]);
    expect(dash[2]![0]).toBeGreaterThan(dash[1]![1]);
  });

  it('les chiffres et accents comptent', () => {
    const [, digits] = estimateWordSpans('I am 2024', 3).map(([s, e]) => e - s) as number[];
    const [, short] = estimateWordSpans('I am 2', 3).map(([s, e]) => e - s) as number[];
    expect(digits).toBeGreaterThan(0);
    expect(short).toBeGreaterThan(0);
    const fr = estimateWordSpans('Ça été élégant', 3);
    expect(fr.every(([s, e]) => e > s)).toBe(true);
  });

  it('wordIndexAtTime suit l’estimation et garde ses bornes', () => {
    const t = 'Hello, my name is Sam.';
    expect(wordIndexAtTime(t, 0, 2)).toBe(-1);
    // Pendant le silence d'attaque, aucun mot n'est encore dit.
    expect(wordIndexAtTime(t, 0.05, 2)).toBe(-1);
    expect(wordIndexAtTime(t, 0.2, 2)).toBe(0);
    // « Hello, » reste surligné pendant la pause de la virgule.
    const spans = estimateWordSpans(t, 2);
    expect(wordIndexAtTime(t, spans[0]![1] + 0.01, 2)).toBe(0);
    expect(wordIndexAtTime(t, 1.95, 2)).toBe(4);
    expect(wordIndexAtTime(t, 10, 2)).toBe(4);
    expect(wordIndexAtTime('', 1, 2)).toBe(-1);
    expect(wordIndexAtTime(t, 1, 0)).toBe(-1);
  });
});

describe('recherche du mot courant dans des temps exacts', () => {
  const spans: [number, number][] = [
    [0.12, 0.5],
    [0.8, 0.95],
    [0.95, 1.2],
    [1.2, 1.32],
    [1.32, 1.7],
  ];
  it('dernier mot commencé, -1 avant le premier', () => {
    expect(wordIndexAtSpans(spans, 0)).toBe(-1);
    expect(wordIndexAtSpans(spans, 0.11)).toBe(-1);
    expect(wordIndexAtSpans(spans, 0.12)).toBe(0);
    // Le silence entre deux mots garde le précédent.
    expect(wordIndexAtSpans(spans, 0.7)).toBe(0);
    expect(wordIndexAtSpans(spans, 0.95)).toBe(2);
    expect(wordIndexAtSpans(spans, 1.25)).toBe(3);
    expect(wordIndexAtSpans(spans, 99)).toBe(4);
    expect(wordIndexAtSpans([], 1)).toBe(-1);
    // Mots de même début (interpolés à durée nulle) : le dernier.
    expect(
      wordIndexAtSpans(
        [
          [0, 1],
          [1, 1],
          [1, 2],
        ],
        1,
      ),
    ).toBe(2);
  });
});

describe('temps des mots en cache à côté du MP3', () => {
  const input = {
    text: 'Hello, my name is Sam.',
    language: 'anglais',
    accent: 'en-US',
    voice: 'female' as const,
  };
  const mp3 = new Uint8Array([73, 68, 51, 1, 2, 3]);
  const sha = createHash('sha256').update(mp3).digest('hex');
  const good: WordTimings = {
    words: [
      [0.12, 0.5],
      [0.8, 0.95],
      [0.95, 1.2],
      [1.2, 1.32],
      [1.32, 1.7],
    ],
    duration: 2.1,
    matched: 5,
  };

  async function audio(text = input.text) {
    __files.clear();
    const path = await ensureTtsAudio(
      { synthesize: async () => mp3.slice().buffer },
      {
        ...input,
        text,
      },
    );
    return path!;
  }

  it('demande une fois au proxy (avec l’empreinte du fichier), puis relit le disque', async () => {
    const path = await audio();
    expect(await audioFileSha256(path)).toBe(sha);
    const align = jest.fn<ReturnType<TimingsClient['align']>, Parameters<TimingsClient['align']>>(
      async () => good,
    );
    expect(await ensureTtsTimings({ align }, input, path)).toEqual(good);
    expect(align).toHaveBeenCalledWith(input, sha);
    expect(ttsTimingsPath(path)).toBe(path.replace(/\.mp3$/, '.json'));
    expect(await readTtsTimings(path)).toEqual(good);

    // Hors ligne ensuite : plus aucun appel.
    const offline = jest.fn(async () => {
      throw new Error('network');
    });
    expect(await ensureTtsTimings({ align: offline }, input, path)).toEqual(good);
    expect(offline).not.toHaveBeenCalled();
  });

  it('ignore une réponse qui ne correspond pas au texte, et le 404 du proxy', async () => {
    const path = await audio();
    const short = { ...good, words: good.words.slice(1) };
    expect(await ensureTtsTimings({ align: async () => short }, input, path)).toBeNull();
    expect(await readTtsTimings(path)).toBeNull();
    expect(await ensureTtsTimings({ align: async () => null }, input, path)).toBeNull();
    expect(await readTtsTimings(path)).toBeNull();
  });

  it('un alignement trop pauvre est gardé (pas de nouvel appel) mais pas utilisé', async () => {
    const path = await audio();
    const poor = { ...good, matched: 1 };
    const align = jest.fn(async () => poor);
    expect(await ensureTtsTimings({ align }, input, path)).toBeNull();
    expect(await ensureTtsTimings({ align }, input, path)).toBeNull();
    expect(align).toHaveBeenCalledTimes(1);
  });

  it('un audio resynthétisé efface les temps de l’ancien', async () => {
    const path = await audio();
    await ensureTtsTimings({ align: async () => good }, input, path);
    new File(Paths.document, path).delete();
    await ensureTtsAudio({ synthesize: async () => mp3.slice().buffer }, input);
    expect(await readTtsTimings(path)).toBeNull();
  });

  it('un fichier de temps illisible vaut absence', async () => {
    const path = await audio();
    await ensureTtsTimings({ align: async () => good }, input, path);
    new File(Paths.document, ttsTimingsPath(path)).write('{oops');
    expect(await readTtsTimings(path)).toBeNull();
  });
});
