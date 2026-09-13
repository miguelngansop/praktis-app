import { create } from 'zustand';

/** Solde de crédits IA de l'appareil, tel que le proxy le renvoie (en-têtes ou GET /credits). */
export interface CreditsState {
  remaining: number;
  total: number;
  /** Prochaine remise à zéro (ISO). */
  resetAt: string | null;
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
    updatedAt: Date.now(),
  });
}

interface FetchOptions {
  baseUrl: string;
  deviceId: string;
  fetchFn?: typeof fetch;
}

/** Interroge `GET /credits` (écran Réglages) ; silencieux en cas d'échec. */
export async function refreshCredits(opts: FetchOptions): Promise<CreditsState | null> {
  try {
    const res = await (opts.fetchFn ?? fetch)(`${opts.baseUrl.replace(/\/$/, '')}/credits`, {
      headers: { 'X-Device-Id': opts.deviceId },
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { remaining: number; total: number; resetAt: string };
    const state = {
      remaining: j.remaining,
      total: j.total,
      resetAt: j.resetAt,
      updatedAt: Date.now(),
    };
    useCredits.getState().set(state);
    return state;
  } catch {
    return null;
  }
}

/** Heure locale de la prochaine remise à zéro (« 02:00 »), pour l'affichage. */
export function resetTimeLabel(resetAt: string | null): string | null {
  if (!resetAt) return null;
  const d = new Date(resetAt);
  if (Number.isNaN(d.getTime())) return null;
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
