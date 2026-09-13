import { applyCreditHeaders } from './credits';
import { AiError, type AiClient, type AiErrorCode } from './types';

interface Options {
  baseUrl: string;
  deviceId: string;
  appVersion: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

const DEFAULT_TIMEOUT = 20_000;

function codeFor(status: number, code?: string): AiErrorCode {
  if (status === 429) return 'quota';
  if (code === 'budget') return 'budget';
  if (status === 400 || status === 422) return 'invalid';
  return 'server';
}

/**
 * Client HTTP vers le mini-proxy : timeout 20 s, un retry sur erreur réseau/serveur. Pas de
 * retry après timeout : l'appel amont continue (et est facturé) ; le proxy fusionne les requêtes
 * identiques, donc « Réessayer » récupère le résultat sans rien redemander à OpenAI.
 */
export function createHttpAiClient(opts: Options): AiClient {
  const fetchFn = opts.fetchFn ?? fetch;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT;

  async function once<T>(path: string, body: unknown): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchFn(`${opts.baseUrl.replace(/\/$/, '')}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Device-Id': opts.deviceId,
          'X-App-Version': opts.appVersion,
        },
        body: JSON.stringify(body),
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
      return (await res.json()) as T;
    } catch (e) {
      if (e instanceof AiError) throw e;
      if ((e as Error).name === 'AbortError') throw new AiError('timeout');
      throw new AiError('network', (e as Error).message);
    } finally {
      clearTimeout(timer);
    }
  }

  async function call<T>(path: string, body: unknown): Promise<T> {
    try {
      return await once<T>(path, body);
    } catch (e) {
      const code = (e as AiError).code;
      if (code === 'network' || code === 'server') return once<T>(path, body);
      throw e;
    }
  }

  return {
    polishContext: (input) => call('/polish-context', input),
    generateModel: (input) => call('/generate-model', input),
    modifyModel: (input) => call('/modify-model', input),
  };
}
