import { repos, useLive, type ExerciseWithModel } from '@/db';
import type { ExerciseStats, SessionWithTakes } from '@/db/repos';

import { matchesQuery } from './search';

export interface HistoryItem extends ExerciseWithModel {
  stats: ExerciseStats;
  sessions: SessionWithTakes[];
}

export function useHistory(query: string) {
  return useLive(() => {
    const all: HistoryItem[] = repos.exercises.listAll().map((e) => ({
      ...e,
      stats: repos.sessions.statsByExercise(e.id),
      sessions: repos.sessions.listByExercise(e.id),
    }));
    const total = repos.sessions.totalReps();
    const found = all.filter((e) => matchesQuery(e, query));
    const archived = all.filter((e) => e.status === 'archived').length;
    return { all, found, total, archived };
  }, [query]);
}

export function useExerciseDetail(exerciseId: string) {
  return useLive(() => {
    const exercise = repos.exercises.get(exerciseId);
    const sessions = repos.sessions.listByExercise(exerciseId);
    const stats = repos.sessions.statsByExercise(exerciseId);
    const versionNumbers = new Map(
      repos.modelVersions.listByExercise(exerciseId).map((v) => [v.id, v.version]),
    );
    return { exercise, sessions, stats, versionNumbers };
  }, [exerciseId]);
}
