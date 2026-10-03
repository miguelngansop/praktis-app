import { repos, type ExerciseWithModel } from '@/db';
import type { Repos } from '@/db/repos';
import { useCreateFlow } from '@/store/createFlow';

type FlowSnapshot = ReturnType<typeof useCreateFlow.getState>;

/**
 * Le titre écrit par l'IA porte la durée de la première version (« Pitch investisseurs — 30 s »).
 * Après une modification ou une retouche, la version gardée n'a plus la même durée : le titre
 * suit la version choisie au lieu d'afficher celle de la V1.
 */
export function titleForVersion(title: string, seconds: number): string {
  return title.replace(/\s*[—–-]\s*\d+\s*s\s*$/u, ` — ${seconds} s`);
}

/** Transforme l'état du flux de création en entraînement persisté (pur, testable). */
export function buildExerciseInput(
  flow: FlowSnapshot,
  settings: { targetLanguage: string; accent: string; voice: string },
) {
  if (!flow.meta || flow.versions.length === 0) throw new Error('Modèle manquant');
  return {
    title: titleForVersion(
      flow.meta.title,
      (flow.versions[flow.currentVersion] ?? flow.versions[0]!).estimatedSeconds,
    ),
    kicker: flow.meta.kicker,
    kind: flow.meta.kind,
    // Un texte de la bibliothèque garde sa langue et son accent (sa voix est déjà synthétisée).
    language: flow.library?.language ?? settings.targetLanguage,
    accent: flow.library?.accent ?? settings.accent,
    voice: settings.voice,
    source: flow.library ? ('library' as const) : ('own' as const),
    libraryItemId: flow.library?.id ?? null,
    contextRaw: flow.contextText,
    contextPolished: flow.contextPolished,
    targetSeconds: flow.library ? flow.versions[0]!.estimatedSeconds : flow.maxSeconds,
    repsPerSession: flow.reps,
    remindersPerDay: flow.perDay,
    keepRecordings: flow.keep,
    versions: flow.versions.map((v, i) => ({ ...v, current: i === flow.currentVersion })),
    reminderTimes: [...flow.hours].sort(),
  };
}

/**
 * Écrit l'entraînement et le renvoie. La replanification des notifications est laissée à
 * l'appelant : l'entraînement existe déjà, un échec de replanification ne doit pas faire
 * croire qu'il manque (l'utilisateur réappuyait et créait un doublon).
 */
export function createExerciseFromFlow(r: Repos = repos): ExerciseWithModel {
  const flow = useCreateFlow.getState();
  const settings = r.settings.get();
  return r.exercises.create(buildExerciseInput(flow, settings));
}
