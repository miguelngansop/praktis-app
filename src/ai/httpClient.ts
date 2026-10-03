import { applyCreditHeaders } from './credits';
import { errorCodeFor, sendWithRetry, type ProxyContext } from './headers';
import { AiError, type AiClient } from './types';

interface Options extends ProxyContext {
  baseUrl: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

const DEFAULT_TIMEOUT = 20_000;

/**
 * Client HTTP vers le mini-proxy : timeout 20 s, un nouvel essai sur erreur réseau ou 5xx (après
 * une courte pause), ou sur 401 avec un jeton frais. Pas de nouvel essai après timeout : l'appel
 * amont continue (et est facturé) ; le proxy fusionne les requêtes identiques, donc « Réessayer »
 * récupère le résultat sans rien redemander à OpenAI.
 */
export function createHttpAiClient(opts: Options): AiClient {
  const fetchFn = opts.fetchFn ?? fetch;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT;

  async function once<T>(path: string, body: unknown, headers: Record<string, string>): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchFn(`${opts.baseUrl.replace(/\/$/, '')}${path}`, {
        method: 'POST',
        headers,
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
        throw new AiError(
          errorCodeFor(res.status, code),
          detail || `HTTP ${res.status}`,
          res.status,
        );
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

  function call<T>(path: string, body: unknown): Promise<T> {
    return sendWithRetry(opts, true, (headers) => once<T>(path, body, headers));
  }

  return {
    polishContext: (input) => call('/polish-context', input),
    generateModel: (input) => call('/generate-model', input),
    modifyModel: (input) => call('/modify-model', input),
  };
}
