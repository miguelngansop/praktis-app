import { applyCreditHeaders } from './credits';
import { AiError, type AiErrorCode } from './types';

/** Situation à jouer, envoyée au proxy qui écrit le rôle du partenaire (miroir de proxy/schemas). */
export interface TalkSessionInput {
  title: string;
  kind: 'pitch' | 'interview' | 'pronunciation' | 'presentation' | 'other';
  context: string;
  modelText?: string;
  targetLanguage: string;
  accent: string;
  voice: 'female' | 'male' | 'custom';
  voiceHint?: string;
}

/** Clé éphémère et configuration renvoyées par `POST /realtime/session`. */
export interface TalkSession {
  clientSecret: string;
  expiresAt: number;
  model: string;
  maxSeconds: number;
}

export interface TalkClient {
  /** Demande une clé éphémère au proxy (forfait de crédits réservé côté serveur). */
  mint(input: TalkSessionInput): Promise<TalkSession>;
}

interface Options {
  baseUrl: string;
  deviceId: string;
  appVersion: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

function codeFor(status: number, code?: string): AiErrorCode {
  if (status === 429) return 'quota';
  if (code === 'budget') return 'budget';
  if (status === 400 || status === 422) return 'invalid';
  return 'server';
}

/** Client de la route conversation : un seul essai (chaque clé signée coûte un forfait). */
export function createHttpTalkClient(opts: Options): TalkClient {
  const fetchFn = opts.fetchFn ?? fetch;
  return {
    async mint(input) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 15_000);
      try {
        const res = await fetchFn(`${opts.baseUrl.replace(/\/$/, '')}/realtime/session`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Device-Id': opts.deviceId,
            'X-App-Version': opts.appVersion,
          },
          body: JSON.stringify(input),
          signal: controller.signal,
        });
        applyCreditHeaders(res.headers);
        if (!res.ok) {
          let detail = '';
          let code: string | undefined;
          try {
            const j = (await res.json()) as { error?: string; code?: string };
            detail = j.error ?? '';
            code = j.code;
          } catch {
            // corps non JSON
          }
          throw new AiError(codeFor(res.status, code), detail || `HTTP ${res.status}`);
        }
        return (await res.json()) as TalkSession;
      } catch (e) {
        if (e instanceof AiError) throw e;
        if ((e as Error).name === 'AbortError') throw new AiError('timeout');
        throw new AiError('network', (e as Error).message);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

/** Sans proxy (mode démo) : la conversation n'est pas disponible. */
export function createMockTalkClient(): TalkClient {
  return {
    mint: async () => {
      throw new AiError('server', 'Conversation indisponible sans proxy');
    },
  };
}

const CALLS_URL = 'https://api.openai.com/v1/realtime/calls';

/**
 * Échange SDP avec OpenAI : l'offre WebRTC de l'app, signée par la clé éphémère, contre la
 * réponse du modèle. Direct (sans proxy) : c'est le trajet le plus court pour l'audio.
 */
export async function exchangeRealtimeSdp(
  session: TalkSession,
  offerSdp: string,
  fetchFn: typeof fetch = fetch,
): Promise<string> {
  let res: Response;
  try {
    res = await fetchFn(`${CALLS_URL}?model=${encodeURIComponent(session.model)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.clientSecret}`,
        'Content-Type': 'application/sdp',
      },
      body: offerSdp,
    });
  } catch (e) {
    throw new AiError('network', (e as Error).message);
  }
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new AiError(res.status === 429 ? 'quota' : 'server', detail || `HTTP ${res.status}`);
  }
  return res.text();
}
