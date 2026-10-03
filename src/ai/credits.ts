import { create } from 'zustand';

import { proxyHeaders, type ProxyContext } from './headers';

export type Plan = 'free' | 'pro';

/** Solde de crédits IA du compte (ou de l'appareil), tel que le proxy le renvoie. */
export interface CreditsState {
  remaining: number;
  total: number;
  /** Prochaine remise à zéro (ISO). */
  resetAt: string | null;
  plan: Plan;
  updatedAt: number;
}

export const useCredits = create<{ credits: CreditsState | null; set: (c: CreditsState) => void }>(
  (set) => ({ credits: null, set: (credits) => set({ credits }) }),
);

/** Met à jour le solde à partir des en-têtes d'une réponse du proxy (aucune requête en plus). */
export function applyCreditHeaders(headers: Headers): void {
  const remaining = Number(headers.get('X-Credits-Remaining'));
  const total = Number(headers.get('X-Credits-Total'));
  if (!Number.isFinite(remaining) || !Number.isFinite(total) || total <= 0) return;
  useCredits.getState().set({
    remaining,
    total,
    resetAt: headers.get('X-Credits-Reset'),
    plan: headers.get('X-Credits-Plan') === 'pro' ? 'pro' : 'free',
    updatedAt: Date.now(),
  });
}

interface FetchOptions extends Omit<ProxyContext, 'appVersion'> {
  baseUrl: string;
  appVersion?: string;
  /** Force le proxy à relire le plan (juste après un achat). */
  fresh?: boolean;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Interroge `GET /credits` (écran Réglages, après un achat) ; silencieux en cas d'échec. Borné à
 * 10 s : sur un réseau qui pend, l'appelant (paywall qui attend le plan Pro) ne reste pas bloqué.
 */
export async function refreshCredits(opts: FetchOptions): Promise<CreditsState | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 10_000);
  try {
    const url = `${opts.baseUrl.replace(/\/$/, '')}/credits${opts.fresh ? '?refresh=1' : ''}`;
    const res = await (opts.fetchFn ?? fetch)(url, {
      headers: await proxyHeaders({ ...opts, appVersion: opts.appVersion ?? '' }, false),
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const j = (await res.json()) as {
      remaining: number;
      total: number;
      resetAt: string;
      plan?: Plan;
    };
    const state: CreditsState = {
      remaining: j.remaining,
      total: j.total,
      resetAt: j.resetAt,
      plan: j.plan === 'pro' ? 'pro' : 'free',
      updatedAt: Date.now(),
    };
    useCredits.getState().set(state);
    return state;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Heure locale de la prochaine remise à zéro (« 02:00 »), pour l'affichage. */
export function resetTimeLabel(resetAt: string | null): string | null {
  if (!resetAt) return null;
  const d = new Date(resetAt);
  if (Number.isNaN(d.getTime())) return null;
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
