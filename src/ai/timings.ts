import { errorCodeFor, sendWithRetry, type ProxyContext } from './headers';
import { normalizeSpeechText, type TtsInput } from './tts';
import { AiError } from './types';

/**
 * Temps de chaque mot d'un audio synthétisé (proxy `POST /tts/align`, Whisper + alignement sur
 * le texte) : un couple `[début, fin]` en secondes du média par mot du texte (découpé sur les
 * blancs, comme l'affichage).
 */
export interface WordTimings {
  words: [number, number][];
  duration: number;
  /** Mots retrouvés dans la transcription ; les autres ont été interpolés. */
  matched: number;
}

export interface TimingsClient {
  /**
   * Temps des mots de l'audio désigné par `input` (la même entrée que pour la synthèse) et dont
   * le fichier a l'empreinte `audioSha256`. `null` si le proxy ne peut pas l'aligner (audio
   * absent ou différent, mode démo) : l'app garde son estimation.
   */
  align(input: TtsInput, audioSha256: string): Promise<WordTimings | null>;
}

/** Valide des temps reçus ou relus sur disque ; `null` s'ils sont inexploitables. */
export function parseWordTimings(raw: unknown): WordTimings | null {
  if (!raw || typeof raw !== 'object') return null;
  const { words, duration, matched } = raw as Record<string, unknown>;
  if (!Array.isArray(words) || typeof duration !== 'number' || !Number.isFinite(duration))
    return null;
  const out: [number, number][] = [];
  for (const w of words) {
    if (!Array.isArray(w) || w.length !== 2) return null;
    const [s, e] = w as unknown[];
    if (
      typeof s !== 'number' ||
      typeof e !== 'number' ||
      !Number.isFinite(s) ||
      !Number.isFinite(e)
    )
      return null;
    out.push([s, e]);
  }
  return { words: out, duration, matched: typeof matched === 'number' ? matched : out.length };
}

/**
 * Des temps sont-ils utilisables pour ce texte ? Un couple par mot affiché, et au moins la moitié
 * des mots retrouvés dans la transcription (sinon elle a dérapé : l'estimation fait mieux).
 */
export function timingsFitText(timings: WordTimings, wordCount: number): boolean {
  return wordCount > 0 && timings.words.length === wordCount && timings.matched * 2 >= wordCount;
}

interface HttpOptions extends ProxyContext {
  baseUrl: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

/**
 * Client d'alignement vers le proxy : la transcription prend quelques secondes, d'où un délai
 * large (rien n'attend ce résultat : la lecture a déjà commencé). 404 = pas d'alignement possible.
 */
export function createHttpTimingsClient(opts: HttpOptions): TimingsClient {
  const fetchFn = opts.fetchFn ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 60_000;

  async function once(
    input: TtsInput,
    audioSha256: string,
    headers: Record<string, string>,
  ): Promise<WordTimings | null> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchFn(`${opts.baseUrl.replace(/\/$/, '')}/tts/align`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ ...input, text: normalizeSpeechText(input.text), audioSha256 }),
        signal: controller.signal,
      });
      if (res.status === 404) return null;
      if (!res.ok) {
        let serverCode: string | undefined;
        try {
          serverCode = ((await res.json()) as { code?: string }).code;
        } catch {
          // corps non JSON
        }
        throw new AiError(errorCodeFor(res.status, serverCode), `HTTP ${res.status}`, res.status);
      }
      return parseWordTimings(await res.json());
    } catch (e) {
      if (e instanceof AiError) throw e;
      if ((e as Error).name === 'AbortError') throw new AiError('timeout');
      throw new AiError('network', (e as Error).message);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    align: (input, audioSha256) =>
      sendWithRetry(opts, true, (headers) => once(input, audioSha256, headers)),
  };
}

/** Mode démo : pas d'alignement (et de toute façon pas d'audio). */
export function createMockTimingsClient(): TimingsClient {
  return { align: async () => null };
}
