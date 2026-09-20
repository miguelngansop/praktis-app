import { repos, type ExerciseWithModel } from '@/db';
import type { Repos } from '@/db/repos';
import { resyncNotifications } from '@/features/notifications';
import { useCreateFlow } from '@/store/createFlow';

type FlowSnapshot = ReturnType<typeof useCreateFlow.getState>;

/** Transforme l'état du flux de création en entraînement persisté (pur, testable). */
export function buildExerciseInput(
  flow: FlowSnapshot,
  settings: { targetLanguage: string; accent: string; voice: string },
) {
  if (!flow.meta || flow.versions.length === 0) throw new Error('Modèle manquant');
  return {
    title: flow.meta.title,
    kicker: flow.meta.kicker,
    kind: flow.meta.kind,
    language: settings.targetLanguage,
    accent: settings.accent,
    voice: settings.voice,
    contextRaw: flow.contextText,
    contextPolished: flow.contextPolished,
    targetSeconds: flow.maxSeconds,
    repsPerSession: flow.reps,
    remindersPerDay: flow.perDay,
    keepRecordings: flow.keep,
    versions: flow.versions.map((v, i) => ({ ...v, current: i === flow.currentVersion })),
    reminderTimes: [...flow.hours].sort(),
  };
}

/** Écrit l'entraînement, replanifie les notifications, renvoie l'entraînement créé. */
export async function createExerciseFromFlow(r: Repos = repos): Promise<ExerciseWithModel> {
  const flow = useCreateFlow.getState();
  const settings = r.settings.get();
  const created = r.exercises.create(buildExerciseInput(flow, settings));
  await resyncNotifications();
  return created;
}
