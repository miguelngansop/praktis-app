import { nextReminder, repos, useLive, type ExerciseWithModel } from '@/db';
import type { ExerciseStats } from '@/db/repos';

export interface HomeExercise extends ExerciseWithModel {
  stats: ExerciseStats;
}

export function useHome() {
  return useLive(() => {
    const active: HomeExercise[] = repos.exercises
      .listActive()
      .map((e) => ({ ...e, stats: repos.sessions.statsByExercise(e.id) }));
    const reminders = repos.reminders.listActive();
    const next = nextReminder(reminders);
    const nextExercise = next ? (active.find((e) => e.id === next.exerciseId) ?? null) : null;
    return { active, next, nextExercise, totalReps: repos.sessions.totalReps() };
  });
}
