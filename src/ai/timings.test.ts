import {
  createHttpTimingsClient,
  createMockTimingsClient,
  parseWordTimings,
  timingsFitText,
} from './timings';
import { AiError } from './types';

const input = {
  text: '  Hello,\n world. ',
  language: 'anglais',
  accent: 'en-US',
  voice: 'female' as const,
};
const sha = 'a'.repeat(64);
const body = {
  words: [
    [0.12, 0.5],
    [0.7, 1.1],
  ],
  duration: 1.4,
  matched: 2,
};

function json(status: number, value: unknown) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('client d’alignement des mots', () => {
  it('poste l’entrée TTS normalisée et l’empreinte à /tts/align', async () => {
    const fetchFn = jest.fn(async (..._args: Parameters<typeof fetch>) => json(200, body));
    const client = createHttpTimingsClient({
      baseUrl: 'https://proxy.test/',
      deviceId: 'device-1234',
      appVersion: '1.0.0',
      fetchFn,
    });
    expect(await client.align(input, sha)).toEqual(body);
    const [url, init] = fetchFn.mock.calls[0]!;
    expect(url).toBe('https://proxy.test/tts/align');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({
      ...input,
      text: 'Hello, world.',
      audioSha256: sha,
    });
    expect((init?.headers as Record<string, string>)['X-Device-Id']).toBe('device-1234');
  });

  it('404 (proxy pas à jour, audio absent ou différent) : pas d’alignement, sans erreur', async () => {
    const fetchFn = jest.fn(async () => json(404, { code: 'no_audio' }));
    const client = createHttpTimingsClient({
      baseUrl: 'https://proxy.test',
      deviceId: 'd',
      appVersion: '1',
      fetchFn,
    });
    expect(await client.align(input, sha)).toBeNull();
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('erreur serveur : un nouvel essai puis une AiError ; 429 sans nouvel essai', async () => {
    const failing = jest.fn(async () => json(502, { error: 'x' }));
    const client = createHttpTimingsClient({
      baseUrl: 'https://proxy.test',
      deviceId: 'd',
      appVersion: '1',
      fetchFn: failing,
    });
    await expect(client.align(input, sha)).rejects.toBeInstanceOf(AiError);
    expect(failing).toHaveBeenCalledTimes(2);

    const limited = jest.fn(async () => json(429, { code: 'rate_limit' }));
    const c2 = createHttpTimingsClient({
      baseUrl: 'https://proxy.test',
      deviceId: 'd',
      appVersion: '1',
      fetchFn: limited,
    });
    await expect(c2.align(input, sha)).rejects.toMatchObject({ code: 'quota' });
    expect(limited).toHaveBeenCalledTimes(1);
  });

  it('valide la réponse', async () => {
    expect(parseWordTimings(body)).toEqual(body);
    expect(parseWordTimings({ words: [[0, 1]], duration: 1 })).toEqual({
      words: [[0, 1]],
      duration: 1,
      matched: 1,
    });
    expect(parseWordTimings(null)).toBeNull();
    expect(parseWordTimings({ words: [[0]], duration: 1 })).toBeNull();
    expect(parseWordTimings({ words: [['a', 1]], duration: 1 })).toBeNull();
    expect(parseWordTimings({ words: [], duration: 'x' })).toBeNull();
    expect(await createMockTimingsClient().align(input, sha)).toBeNull();
  });

  it('temps utilisables : un couple par mot, au moins la moitié retrouvés', () => {
    const t = parseWordTimings(body)!;
    expect(timingsFitText(t, 2)).toBe(true);
    expect(timingsFitText(t, 3)).toBe(false);
    expect(timingsFitText({ ...t, matched: 0 }, 2)).toBe(false);
    expect(timingsFitText({ ...t, words: [] }, 0)).toBe(false);
  });
});
