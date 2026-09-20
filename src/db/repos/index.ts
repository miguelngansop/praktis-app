import type { Db, RepoDeps } from '../types';
import { makeExerciseRepo } from './exerciseRepo';
import { makeLibraryRepo } from './libraryRepo';
import { makeModelVersionRepo } from './modelVersionRepo';
import { makeReminderRepo } from './reminderRepo';
import { makeSessionRepo } from './sessionRepo';
import { makeSettingsRepo } from './settingsRepo';

export function createRepos(db: Db, deps: RepoDeps) {
  return {
    settings: makeSettingsRepo(db, deps),
    exercises: makeExerciseRepo(db, deps),
    modelVersions: makeModelVersionRepo(db, deps),
    reminders: makeReminderRepo(db, deps),
    sessions: makeSessionRepo(db, deps),
    library: makeLibraryRepo(db, deps),
  };
}

export type Repos = ReturnType<typeof createRepos>;
export type { CreateExerciseInput, ExerciseWithModel } from './exerciseRepo';
export type { ActiveReminder } from './reminderRepo';
export type { CatalogItem } from './libraryRepo';
export type { ExerciseStats, SessionWithTakes } from './sessionRepo';
