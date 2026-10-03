import { meteringToLevel } from './recorder';
import { mergeTranscript } from './stt';
import { countWords, estimateDurationSec, wordIndexAtTime } from './text';
import { ensureTtsAudio, ttsCacheKey, ttsRelativePath } from './ttsCache';

describe('text helpers', () => {
  it('estimateDurationSec ≈ 2,5 mots/s, ajusté par la vitesse', () => {
    const text = 'mot '.repeat(75);
    expect(countWords(text)).toBe(75);
    expect(estimateDurationSec(text)).toBe(30);
    expect(estimateDurationSec(text, 1.25)).toBe(24);
    expect(estimateDurationSec('', 1)).toBe(1);
  });
  it('wordIndexAtTime estime le mot courant sur la durée', () => {
    const t = 'un deux trois quatre';
    expect(wordIndexAtTime(t, 0, 4)).toBe(-1);
    expect(wordIndexAtTime(t, 1, 4)).toBe(1);
    expect(wordIndexAtTime(t, 3.9, 4)).toBe(3);
    expect(wordIndexAtTime(t, 10, 4)).toBe(3);
    expect(wordIndexAtTime('', 1, 4)).toBe(-1);
  });
});

describe('cache TTS', () => {
  const input = { text: 'Hello.', language: 'anglais', accent: 'en-US', voice: 'female' as const };

  it('clé stable, dépendante de la voix', async () => {
    const a = await ttsCacheKey(input);
    expect(a).toBe(await ttsCacheKey({ ...input }));
    expect(a).not.toBe(await ttsCacheKey({ ...input, voice: 'male' }));
    // Espaces et sauts de ligne n'entrent pas dans la clé : pas de resynthèse pour une retouche invisible.
    expect(a).toBe(await ttsCacheKey({ ...input, text: '  Hello.\n' }));
    expect(ttsRelativePath(a)).toBe(`tts/${a}.mp3`);
  });

  it('synthétise une fois puis relit le cache', async () => {
    const synthesize = jest.fn(async () => new Uint8Array([1, 2, 3]).buffer as ArrayBuffer);
    const client = { synthesize };
    const p1 = await ensureTtsAudio(client, input);
    const p2 = await ensureTtsAudio(client, input);
    expect(p1).toMatch(/^tts\/.+\.mp3$/);
    expect(p2).toBe(p1);
    expect(synthesize).toHaveBeenCalledTimes(1);
  });

  it('renvoie null sans audio (mode démo)', async () => {
    const client = { synthesize: async () => new ArrayBuffer(0) };
    expect(await ensureTtsAudio(client, { ...input, text: 'Autre.' })).toBeNull();
  });
});

describe('recorder / stt helpers', () => {
  it('meteringToLevel borne dans 0–1', () => {
    expect(meteringToLevel(undefined)).toBe(0);
    expect(meteringToLevel(-160)).toBe(0);
    expect(meteringToLevel(-25)).toBe(0.5);
    expect(meteringToLevel(0)).toBe(1);
  });
  it('mergeTranscript', () => {
    expect(mergeTranscript('', 'bonjour')).toBe('bonjour');
    expect(mergeTranscript('bonjour', ' tout le monde ')).toBe('bonjour tout le monde');
    expect(mergeTranscript('a', '')).toBe('a');
  });
});
