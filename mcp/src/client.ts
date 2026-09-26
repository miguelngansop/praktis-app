/** Client des routes `/admin/library` du proxy. Le proxy valide tout ; ce client transporte. */

export type Status = 'draft' | 'published';

export interface Item {
  id: string;
  level: string;
  theme: string;
  accent: string;
  title: string;
  situation: string;
  text: string;
  translation: string;
  keyPhrase?: string;
  publishedAt: string;
}

export interface AdminItem extends Item {
  status: Status;
  position: number;
  updatedAt: string;
}

export interface WriteResult {
  action: 'create' | 'update' | 'delete';
  version: number;
  item: (Item & { status: Status; position: number }) | null;
  dryRun: boolean;
  audio?: Record<'female' | 'male', 'cached' | 'synthesized' | 'failed'> | null;
}

export interface Revision {
  id: number;
  itemId: string;
  action: 'create' | 'update' | 'delete';
  before: (Item & { status: Status; position: number }) | null;
  after: (Item & { status: Status; position: number }) | null;
  actor: string;
  createdAt: string;
}

/** Erreur du proxy : statut HTTP (0 = injoignable) et, pour un 422, la liste des problèmes. */
export class AdminError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly issues: string[] = [],
  ) {
    super(message);
  }
}

export interface AdminClientOptions {
  baseUrl: string;
  token: string;
  fetchFn?: typeof fetch;
}

export function createAdminClient({ baseUrl, token, fetchFn = fetch }: AdminClientOptions) {
  const root = baseUrl.replace(/\/+$/, '');

  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetchFn(`${root}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(120_000),
      });
    } catch (e) {
      throw new AdminError(0, `Proxy injoignable (${root}) : ${(e as Error).message}`);
    }
    const data = (await res.json().catch(() => ({}))) as { error?: string; issues?: string[] };
    if (!res.ok) {
      // Un 404 sans message JSON : les routes /admin n'existent pas sur ce proxy.
      const hint =
        res.status === 401
          ? ' — vérifie PRAKTIS_ADMIN_TOKEN (même valeur que ADMIN_TOKEN sur Railway)'
          : res.status === 404 && !data.error
            ? ' — l’édition n’est pas active sur ce proxy (DATABASE_URL et ADMIN_TOKEN requis)'
            : '';
      throw new AdminError(
        res.status,
        `${data.error ?? `HTTP ${res.status}`}${hint}`,
        data.issues ?? [],
      );
    }
    return data as T;
  }

  const enc = encodeURIComponent;
  return {
    baseUrl: root,
    languages: () =>
      call<{
        languages: { language: string; version: number; items: number; published: number }[];
      }>('GET', '/admin/library'),
    list: (language: string) =>
      call<{ version: number; items: AdminItem[] }>('GET', `/admin/library/${enc(language)}`),
    save: (
      language: string,
      item: Item,
      opts: { status?: Status; position?: number; dryRun?: boolean } = {},
    ) => {
      const { id, ...content } = item;
      const { dryRun, ...placement } = opts;
      return call<WriteResult>(
        'PUT',
        `/admin/library/${enc(language)}/items/${enc(id)}${dryRun ? '?dryRun=1' : ''}`,
        { ...content, ...placement },
      );
    },
    remove: (language: string, id: string) =>
      call<WriteResult>('DELETE', `/admin/library/${enc(language)}/items/${enc(id)}`),
    reorder: (language: string, ids: string[]) =>
      call<{ version: number }>('PUT', `/admin/library/${enc(language)}/order`, { ids }),
    revisions: (language: string, opts: { itemId?: string; limit?: number } = {}) => {
      const q = new URLSearchParams();
      if (opts.itemId) q.set('item', opts.itemId);
      if (opts.limit) q.set('limit', String(opts.limit));
      const qs = q.size ? `?${q}` : '';
      return call<Revision[]>('GET', `/admin/library/${enc(language)}/revisions${qs}`);
    },
    revert: (revisionId: number) =>
      call<WriteResult>('POST', `/admin/library/revisions/${revisionId}/revert`),
    export: (language: string) =>
      call<{ language: string; version: number; items: Item[] }>(
        'GET',
        `/admin/library/${enc(language)}/export`,
      ),
  };
}

export type AdminClient = ReturnType<typeof createAdminClient>;
