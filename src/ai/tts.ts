import { applyCreditHeaders } from './credits';
import { AiError } from './types';

export interface TtsInput {
  text: string;
  /** Nom de la langue en clair (« anglais ») — sert aux instructions de rendu. */
  language: string;
  /** Locale de l'accent (« en-US »). */
  accent: string;
  voice: 'female' | 'male' | 'custom';
  voiceHint?: string;
  tone?: string;
}

/** Texte à synthétiser : espaces normalisés (même clé de cache pour une retouche invisible). */
export function normalizeSpeechText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

export interface TtsClient {
  /** Audio MP3 du texte ; tampon vide = indisponible (mode démo). */
  synthesize(input: TtsInput): Promise<ArrayBuffer>;
}

interface HttpOptions {
  baseUrl: string;
  deviceId: string;
  appVersion: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

/** Client TTS vers le proxy (`POST /tts`) : timeout 30 s, un retry sur erreur réseau/serveur (pas après timeout). */
export function createHttpTtsClient(opts: HttpOptions): TtsClient {
  const fetchFn = opts.fetchFn ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 30_000;

  async function once(input: TtsInput): Promise<ArrayBuffer> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchFn(`${opts.baseUrl.replace(/\/$/, '')}/tts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Device-Id': opts.deviceId,
          'X-App-Version': opts.appVersion,
        },
        body: JSON.stringify({ ...input, text: normalizeSpeechText(input.text) }),
        signal: controller.signal,
      });
      applyCreditHeaders(res.headers);
      if (!res.ok) {
        let serverCode: string | undefined;
        try {
          serverCode = ((await res.json()) as { code?: string }).code;
        } catch {
          // corps non JSON
        }
        const code =
          res.status === 429
            ? 'quota'
            : serverCode === 'budget'
              ? 'budget'
              : res.status === 422 || res.status === 400
                ? 'invalid'
                : 'server';
        throw new AiError(code, `HTTP ${res.status}`);
      }
      return await res.arrayBuffer();
    } catch (e) {
      if (e instanceof AiError) throw e;
      if ((e as Error).name === 'AbortError') throw new AiError('timeout');
      throw new AiError('network', (e as Error).message);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    async synthesize(input) {
      try {
        return await once(input);
      } catch (e) {
        const code = (e as AiError).code;
        if (code === 'network' || code === 'server') return once(input);
        throw e;
      }
    },
  };
}

/** Mode démo : aucun audio (l'app simule la lecture par estimation temporelle). */
export function createMockTtsClient(): TtsClient {
  return { synthesize: async () => new ArrayBuffer(0) };
}
