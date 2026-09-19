import type { Plan } from './entitlements.js';
import { createMemoryUsageStore, type UsageStore } from './usageStore.js';

/**
 * Crédits : une unité ≈ 0,3 c€ de coût OpenAI (ordre de grandeur). Chaque route coûte en
 * proportion de ce qu'elle facture réellement ; un résultat servi depuis le cache ne coûte rien
 * et un appel amont en échec est remboursé.
 */
export const ROUTE_COSTS = {
  /** gpt-5.4-mini, effort bas. */
  polish: 1,
  /** gpt-5.4 avec raisonnement : le poste le plus cher. */
  generate: 6,
  /** gpt-5.4-mini, édition ciblée. */
  modify: 2,
  /**
   * Conversation en direct (gpt-realtime, audio dans les deux sens) : le poste le plus cher,
   * facturé au forfait à l'ouverture pour 4 minutes au plus (durée appliquée par l'app).
   */
  talk: 20,
} as const;

/** Voix : 1 crédit + 1 par tranche de 400 caractères (≈ 30 s de parole = 3 crédits). */
export const TTS_CHARS_PER_CREDIT = 400;
export function ttsCost(text: string): number {
  return 1 + Math.ceil(text.length / TTS_CHARS_PER_CREDIT);
}

export interface CreditsOptions {
  /** Crédits par identité (utilisateur ou appareil) et par jour (UTC), plan gratuit. */
  dailyPerDevice: number;
  /** Même chose pour le plan Pro (défaut : 5 × le gratuit). */
  dailyPro?: number;
  /** Plafond global du service par jour, tous appareils confondus (protège la facture). */
  dailyBudget: number;
  /** Plafond global par mois. */
  monthlyBudget: number;
  store?: UsageStore;
  now?: () => number;
}

export type DenyReason = 'device' | 'budget';

export interface Reservation {
  ok: true;
  cost: number;
  /** Annule la dépense (appel amont en échec). */
  refund(): void;
}
export interface Denial {
  ok: false;
  reason: DenyReason;
}

export interface CreditsStatus {
  remaining: number;
  total: number;
  /** Prochaine remise à zéro (minuit UTC), ISO 8601. */
  resetAt: string;
}

const DAY_MS = 24 * 3600 * 1000;

export function createCredits(opts: CreditsOptions) {
  const store = opts.store ?? createMemoryUsageStore();
  const now = opts.now ?? Date.now;

  const dayKey = (t = now()) => new Date(t).toISOString().slice(0, 10);
  const monthKey = (t = now()) => new Date(t).toISOString().slice(0, 7);
  const deviceKey = (id: string) => `d:${id}:${dayKey()}`;
  const dailyPro = opts.dailyPro ?? opts.dailyPerDevice * 5;
  const quota = (plan: Plan) => (plan === 'pro' ? dailyPro : opts.dailyPerDevice);

  let lastPruneDay = '';
  function pruneIfNewDay() {
    const day = dayKey();
    if (day === lastPruneDay) return;
    lastPruneDay = day;
    const month = monthKey();
    // On garde le jour courant et le mois courant ; le reste est périmé.
    store.prune((k) => k.endsWith(`:${day}`) || k === `g:${day}` || k === `m:${month}`);
  }

  function remainingFor(deviceId: string, plan: Plan): number {
    return Math.max(0, quota(plan) - store.get(deviceKey(deviceId)));
  }

  return {
    /** Réserve `cost` crédits pour l'identité (et le budget global), ou refuse. */
    reserve(deviceId: string, cost: number, plan: Plan = 'free'): Reservation | Denial {
      pruneIfNewDay();
      if (remainingFor(deviceId, plan) < cost) return { ok: false, reason: 'device' };
      const g = `g:${dayKey()}`;
      const m = `m:${monthKey()}`;
      if (store.get(g) + cost > opts.dailyBudget || store.get(m) + cost > opts.monthlyBudget)
        return { ok: false, reason: 'budget' };
      const d = deviceKey(deviceId);
      store.add(d, cost);
      store.add(g, cost);
      store.add(m, cost);
      let refunded = false;
      return {
        ok: true,
        cost,
        refund() {
          if (refunded) return;
          refunded = true;
          store.add(d, -cost);
          store.add(g, -cost);
          store.add(m, -cost);
        },
      };
    },

    status(deviceId: string, plan: Plan = 'free'): CreditsStatus {
      pruneIfNewDay();
      const t = now();
      const resetAt = new Date(Math.floor(t / DAY_MS) * DAY_MS + DAY_MS).toISOString();
      return { remaining: remainingFor(deviceId, plan), total: quota(plan), resetAt };
    },

    /** Consommation globale du jour et du mois (supervision). */
    usage() {
      return { day: store.get(`g:${dayKey()}`), month: store.get(`m:${monthKey()}`) };
    },
  };
}

export type Credits = ReturnType<typeof createCredits>;
