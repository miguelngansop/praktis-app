import { create } from 'zustand';

import type { GenerateModelOutput, ModifyModelOutput } from '@/ai/types';
import type { LibraryItem, ModelOrigin } from '@/db/schema';

export interface DraftVersion {
  text: string;
  origin: ModelOrigin;
  instruction: string | null;
  estimatedSeconds: number;
}

/** Durée maximale du modèle, en secondes : le modèle vise en dessous, jamais au-dessus. */
export const MAX_SECONDS_OPTIONS = [15, 30, 45, 60, 90] as const;
export type MaxSeconds = (typeof MAX_SECONDS_OPTIONS)[number];

export type Reps = 3 | 5 | 8;
export type PerDay = 1 | 2 | 3;
/** Heures proposées par défaut quand on ajoute un rappel, dans cet ordre. */
export const HOUR_PRESETS = ['08:00', '18:30', '12:30', '21:00'] as const;

/** Toutes les demi-heures sélectionnables, de 06:00 à 22:30. */
export const HOUR_OPTIONS: string[] = Array.from({ length: 34 }, (_, i) => {
  const h = 6 + Math.floor(i / 2);
  return `${String(h).padStart(2, '0')}:${i % 2 ? '30' : '00'}`;
});

export type Slot = 'morning' | 'noon' | 'afternoon' | 'evening' | 'night';

/** Moment de la journée d'une heure « HH:MM » (libellé du sélecteur). */
export function slotOf(hour: string): Slot {
  const [h = 0, m = 0] = hour.split(':').map(Number);
  const mins = h * 60 + m;
  if (mins < 11 * 60 + 30) return 'morning';
  if (mins < 14 * 60) return 'noon';
  if (mins < 17 * 60 + 30) return 'afternoon';
  if (mins < 20 * 60) return 'evening';
  return 'night';
}

/** Complète `hours` jusqu'à `perDay` entrées avec les presets non utilisés, triées. */
function fillHours(hours: string[], perDay: number): string[] {
  const next = hours.slice(0, perDay);
  for (const h of HOUR_PRESETS) {
    if (next.length >= perDay) break;
    if (!next.includes(h)) next.push(h);
  }
  return next.sort();
}

interface CreateFlowState {
  /** Étape 1 */
  contextText: string;
  contextPolished: string | null;
  maxSeconds: MaxSeconds;
  /** Étape 2 */
  meta: Pick<GenerateModelOutput, 'title' | 'kicker' | 'kind'> | null;
  versions: DraftVersion[];
  currentVersion: number;
  /** Étape 3 */
  reps: Reps;
  perDay: PerDay;
  /** Une heure « HH:MM » par rappel : toujours `perDay` entrées, triées. */
  hours: string[];
  keep: boolean;
  /** Id de l'entraînement créé (ouvre la sheet « Entraînement créé »). */
  createdId: string | null;
  /** Texte de la bibliothèque à l'origine du flux (langue et accent du texte, pas des réglages). */
  library: Pick<LibraryItem, 'id' | 'language' | 'accent'> | null;

  setContext: (text: string) => void;
  setPolished: (text: string | null) => void;
  setMaxSeconds: (s: MaxSeconds) => void;
  setGenerated: (out: GenerateModelOutput) => void;
  addModified: (out: ModifyModelOutput, instruction: string) => void;
  addManual: (text: string, estimatedSeconds: number) => void;
  selectVersion: (index: number) => void;
  setReps: (r: Reps) => void;
  setPerDay: (n: PerDay) => void;
  setHour: (index: number, h: string) => void;
  setKeep: (k: boolean) => void;
  setCreatedId: (id: string | null) => void;
  /** Démarre le flux à l'étape Planning avec un texte de la bibliothèque (1 rappel par jour). */
  startFromLibrary: (item: LibraryItem) => void;
  reset: () => void;
}

const initial = {
  contextText: '',
  contextPolished: null,
  maxSeconds: 30 as MaxSeconds,
  meta: null,
  versions: [] as DraftVersion[],
  currentVersion: 0,
  reps: 5 as Reps,
  perDay: 2 as PerDay,
  hours: ['08:00', '18:30'],
  keep: true,
  createdId: null,
  library: null,
};

/** État porté entre les trois écrans de création ; vidé à l'annulation ou après création. */
export const useCreateFlow = create<CreateFlowState>((set) => ({
  ...initial,
  setContext: (contextText) => set({ contextText }),
  setPolished: (contextPolished) => set({ contextPolished }),
  setMaxSeconds: (maxSeconds) => set({ maxSeconds }),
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
  setPerDay: (perDay) => set((s) => ({ perDay, hours: fillHours(s.hours, perDay) })),
  setHour: (index, h) =>
    set((s) => {
      // Une même heure ne peut pas porter deux rappels : on échange avec l'autre rappel.
      const hours = [...s.hours];
      const dup = hours.indexOf(h);
      if (dup >= 0 && dup !== index) hours[dup] = hours[index]!;
      hours[index] = h;
      return { hours: hours.sort() };
    }),
  setKeep: (keep) => set({ keep }),
  setCreatedId: (createdId) => set({ createdId }),
  startFromLibrary: (item) =>
    set({
      ...initial,
      contextText: item.situation,
      maxSeconds: 30,
      meta: { title: item.title, kicker: kickerFor(item.language), kind: 'daily' },
      versions: [
        { text: item.text, origin: 'library', instruction: null, estimatedSeconds: item.seconds },
      ],
      currentVersion: 0,
      perDay: 1,
      hours: ['18:30'],
      library: { id: item.id, language: item.language, accent: item.accent },
    }),
  reset: () => set({ ...initial, hours: [...initial.hours] }),
}));

/** Kicker d'un texte de la bibliothèque : « Quotidien · EN ». */
export function kickerFor(language: string): string {
  return `Quotidien · ${language.slice(0, 2).toUpperCase()}`;
}

/** Résumé « 5 répétitions · 2 rappels par jour · 08:00, 18:30 ». */
export function currentDraftText(
  s: Pick<CreateFlowState, 'versions' | 'currentVersion'>,
): DraftVersion | null {
  return s.versions[s.currentVersion] ?? null;
}
