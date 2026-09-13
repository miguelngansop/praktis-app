import { create } from 'zustand';

import type { GenerateModelOutput, ModifyModelOutput } from '@/ai/types';
import type { ModelOrigin } from '@/db/schema';

export interface DraftVersion {
  text: string;
  origin: ModelOrigin;
  instruction: string | null;
  estimatedSeconds: number;
}

export type Reps = 3 | 5 | 8;
export type PerDay = 1 | 2 | 3;
export const HOUR_PRESETS = ['08:00', '12:30', '18:30', '21:00'] as const;

interface CreateFlowState {
  /** Étape 1 */
  contextText: string;
  contextPolished: string | null;
  /** Étape 2 */
  meta: Pick<GenerateModelOutput, 'title' | 'kicker' | 'kind'> | null;
  versions: DraftVersion[];
  currentVersion: number;
  /** Étape 3 */
  reps: Reps;
  perDay: PerDay;
  hours: string[];
  keep: boolean;
  /** Id de l'entraînement créé (ouvre la sheet « Entraînement créé »). */
  createdId: string | null;

  setContext: (text: string) => void;
  setPolished: (text: string | null) => void;
  setGenerated: (out: GenerateModelOutput) => void;
  addModified: (out: ModifyModelOutput, instruction: string) => void;
  addManual: (text: string, estimatedSeconds: number) => void;
  selectVersion: (index: number) => void;
  setReps: (r: Reps) => void;
  setPerDay: (n: PerDay) => void;
  toggleHour: (h: string) => void;
  setKeep: (k: boolean) => void;
  setCreatedId: (id: string | null) => void;
  reset: () => void;
}

const initial = {
  contextText: '',
  contextPolished: null,
  meta: null,
  versions: [] as DraftVersion[],
  currentVersion: 0,
  reps: 5 as Reps,
  perDay: 2 as PerDay,
  hours: ['08:00', '18:30'],
  keep: true,
  createdId: null,
};

/** État porté entre les trois écrans de création ; vidé à l'annulation ou après création. */
export const useCreateFlow = create<CreateFlowState>((set) => ({
  ...initial,
  setContext: (contextText) => set({ contextText }),
  setPolished: (contextPolished) => set({ contextPolished }),
  setGenerated: (out) =>
    set({
      meta: { title: out.title, kicker: out.kicker, kind: out.kind },
      versions: [
        {
          text: out.text,
          origin: 'ai_initial',
          instruction: null,
          estimatedSeconds: out.estimatedSeconds,
        },
      ],
      currentVersion: 0,
    }),
  addModified: (out, instruction) =>
    set((s) => ({
      versions: [
        ...s.versions,
        {
          text: out.text,
          origin: 'ai_modified',
          instruction,
          estimatedSeconds: out.estimatedSeconds,
        },
      ],
      currentVersion: s.versions.length,
    })),
  addManual: (text, estimatedSeconds) =>
    set((s) => ({
      versions: [...s.versions, { text, origin: 'manual', instruction: null, estimatedSeconds }],
      currentVersion: s.versions.length,
    })),
  selectVersion: (currentVersion) => set({ currentVersion }),
  setReps: (reps) => set({ reps }),
  setPerDay: (perDay) =>
    set((s) => {
      // Garde au plus `perDay` heures, en priorité celles déjà choisies.
      const hours = s.hours.length > perDay ? s.hours.slice(0, perDay) : s.hours;
      return { perDay, hours };
    }),
  toggleHour: (h) =>
    set((s) => {
      if (s.hours.includes(h)) return { hours: s.hours.filter((x) => x !== h) };
      const next = [...s.hours, h].sort();
      // Au-delà de `perDay`, on remplace la plus ancienne sélection.
      return { hours: next.length > s.perDay ? next.filter((x) => x !== s.hours[0]) : next };
    }),
  setKeep: (keep) => set({ keep }),
  setCreatedId: (createdId) => set({ createdId }),
  reset: () => set({ ...initial, hours: [...initial.hours] }),
}));

/** Résumé « 5 répétitions · 2 rappels par jour · 08:00, 18:30 ». */
export function currentDraftText(
  s: Pick<CreateFlowState, 'versions' | 'currentVersion'>,
): DraftVersion | null {
  return s.versions[s.currentVersion] ?? null;
}
