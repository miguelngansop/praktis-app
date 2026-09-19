/** Contexte d'appel commun aux clients du proxy. */
export interface ProxyContext {
  deviceId: string;
  appVersion: string;
  /** Jeton de session Clerk ; `null` sans compte. Absent en tests. */
  getToken?: () => Promise<string | null>;
}

/** En-têtes d'une requête au proxy : appareil, version, et le jeton de session s'il y en a un. */
export async function proxyHeaders(
  ctx: ProxyContext,
  json = true,
): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'X-Device-Id': ctx.deviceId,
    'X-App-Version': ctx.appVersion,
  };
  if (json) headers['Content-Type'] = 'application/json';
  const token = ctx.getToken ? await ctx.getToken().catch(() => null) : null;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

/** Statut HTTP → code d'erreur IA commun aux clients. */
export function errorCodeFor(status: number, code?: string) {
  if (status === 401) return 'auth' as const;
  if (status === 429) return 'quota' as const;
  if (code === 'budget') return 'budget' as const;
  if (status === 400 || status === 422) return 'invalid' as const;
  return 'server' as const;
}
