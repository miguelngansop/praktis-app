import { log } from '@/lib/log';

import { AiError } from './types';

/** Contexte d'appel commun aux clients du proxy. */
export interface ProxyContext {
  deviceId: string;
  appVersion: string;
  /**
   * Jeton de session Clerk ; `null` sans compte. Lève si une session existe mais que le jeton
   * n'a pas pu être obtenu. Absent en tests.
   */
  getToken?: (opts?: { skipCache?: boolean }) => Promise<string | null>;
}

export interface HeaderOptions {
  /** Redemande un jeton à Clerk au lieu de prendre celui du cache (après un 401). */
  freshToken?: boolean;
  /**
   * Route publique (bibliothèque) : le jeton est un bonus, son échec ne bloque pas la requête.
   * Ailleurs, partir sans jeton alors qu'on est connecté vaudrait un faux « session expirée ».
   */
  tokenOptional?: boolean;
}

/** En-têtes d'une requête au proxy : appareil, version, et le jeton de session s'il y en a un. */
export async function proxyHeaders(
  ctx: ProxyContext,
  json = true,
  opts: HeaderOptions = {},
): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'X-Device-Id': ctx.deviceId,
    'X-App-Version': ctx.appVersion,
  };
  if (json) headers['Content-Type'] = 'application/json';
  let token: string | null = null;
  if (ctx.getToken) {
    try {
      token = await ctx.getToken(opts.freshToken ? { skipCache: true } : undefined);
    } catch (e) {
      if (!opts.tokenOptional) {
        // Session présente mais jeton introuvable : presque toujours le réseau (Clerk n'a pas pu
        // rafraîchir le jeton). Erreur réseau, que l'UI présente comme telle.
        log.handled(e, { where: 'proxyHeaders.token' });
        throw new AiError('network', 'jeton de session indisponible');
      }
    }
  }
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

/** Statut HTTP → code d'erreur IA commun aux clients. */
export function errorCodeFor(status: number, code?: string) {
  if (status === 401) return 'auth' as const;
  // Adresse de test Clerk refusée par le proxy : réponse définitive, jamais retentée.
  if (status === 403 && code === 'test_account') return 'account' as const;
  if (status === 429) return 'quota' as const;
  if (code === 'budget') return 'budget' as const;
  if (status === 400 || status === 422) return 'invalid' as const;
  return 'server' as const;
}

/**
 * Vaut-il la peine de retenter ? Réseau coupé ou 5xx seulement : un 402/403/404 donnera la même
 * réponse, et un timeout laisse l'appel amont tourner (le retenter le facturerait deux fois).
 */
export function isRetryable(e: unknown): boolean {
  if (!(e instanceof AiError)) return false;
  if (e.code === 'network') return true;
  return e.code === 'server' && (e.status ?? 0) >= 500;
}

/**
 * Pause avant l'unique nouvel essai : 500–1000 ms. Retenter aussitôt retombe souvent dans la même
 * coupure ; la part aléatoire évite que des appareils coupés ensemble reviennent tous en même temps.
 */
export function retryPause(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 500 + Math.random() * 500));
}

/**
 * Politique commune d'envoi au proxy, au plus deux tentatives :
 * - 401 alors qu'un jeton était joint → un nouvel essai avec un jeton frais (celui du cache a pu
 *   expirer juste avant l'envoi) ;
 * - erreur réseau ou 5xx → un nouvel essai après une courte pause.
 * `send` reçoit les en-têtes à utiliser et lève des `AiError`.
 */
export async function sendWithRetry<T>(
  ctx: ProxyContext,
  json: boolean,
  send: (headers: Record<string, string>) => Promise<T>,
): Promise<T> {
  const headers = await proxyHeaders(ctx, json);
  try {
    return await send(headers);
  } catch (e) {
    if (e instanceof AiError && e.code === 'auth' && headers.Authorization) {
      return send(await proxyHeaders(ctx, json, { freshToken: true }));
    }
    if (!isRetryable(e)) throw e;
    await retryPause();
    return send(await proxyHeaders(ctx, json));
  }
}
