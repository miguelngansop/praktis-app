import { and, desc, eq, inArray } from 'drizzle-orm';

import {
  exercises,
  modelVersions,
  reminders,
  sessions,
  takes,
  type Exercise,
  type ExerciseKind,
  type ExerciseSource,
  type ModelOrigin,
  type ModelVersion,
} from '../schema';
import type { Db, RepoDeps } from '../types';

export interface CreateExerciseInput {
  title: string;
  kicker: string;
  kind: ExerciseKind;
  language: string;
  accent: string;
  voice: string;
  contextRaw: string;
  contextPolished?: string | null;
  /** Durée maximale du modèle (s), défaut 30. */
  targetSeconds?: number;
  repsPerSession: number;
  remindersPerDay: number;
  keepRecordings: boolean;
  /** Origine du texte ; `library` avec l'identifiant du texte de la bibliothèque. */
  source?: ExerciseSource;
  libraryItemId?: string | null;
  /** Versions du modèle, dans l'ordre ; la dernière marquée `current` (ou la dernière de la liste). */
  versions: {
    text: string;
    origin: ModelOrigin;
    instruction?: string | null;
    estimatedSeconds: number;
    current?: boolean;
  }[];
  /** Heures « HH:MM ». */
  reminderTimes: string[];
}

export interface ExerciseWithModel extends Exercise {
  currentVersion: ModelVersion | null;
}

export function makeExerciseRepo(db: Db, deps: RepoDeps) {
  function withModel(e: Exercise): ExerciseWithModel {
    const currentVersion = e.currentVersionId
      ? (db.select().from(modelVersions).where(eq(modelVersions.id, e.currentVersionId)).get() ??
        null)
      : null;
    return { ...e, currentVersion };
  }

  return {
    create(input: CreateExerciseInput): ExerciseWithModel {
      if (!input.versions.length)
        throw new Error('Un entraînement a besoin d’au moins une version du modèle');
      const id = deps.newId();
      const t = deps.now();
      return db.transaction((tx) => {
        tx.insert(exercises)
          .values({
            id,
            title: input.title,
            kicker: input.kicker,
            kind: input.kind,
            language: input.language,
            accent: input.accent,
            voice: input.voice,
            contextRaw: input.contextRaw,
            contextPolished: input.contextPolished ?? null,
            targetSeconds: input.targetSeconds ?? 30,
            repsPerSession: input.repsPerSession,
            remindersPerDay: input.remindersPerDay,
            keepRecordings: input.keepRecordings,
            source: input.source ?? 'own',
            libraryItemId: input.libraryItemId ?? null,
            createdAt: t,
            updatedAt: t,
          })
          .run();
        let currentId: string | null = null;
        input.versions.forEach((v, i) => {
          const vid = deps.newId();
          tx.insert(modelVersions)
            .values({
              id: vid,
              exerciseId: id,
              version: i + 1,
              origin: v.origin,
              instruction: v.instruction ?? null,
              text: v.text,
              estimatedSeconds: v.estimatedSeconds,
              createdAt: t + i,
            })
            .run();
          if (v.current || i === input.versions.length - 1)
            currentId = currentId && !v.current ? currentId : vid;
        });
        tx.update(exercises).set({ currentVersionId: currentId }).where(eq(exercises.id, id)).run();
        for (const time of input.reminderTimes) {
          tx.insert(reminders).values({ id: deps.newId(), exerciseId: id, timeOfDay: time }).run();
        }
        const row = tx.select().from(exercises).where(eq(exercises.id, id)).get()!;
        const cv = currentId
          ? (tx.select().from(modelVersions).where(eq(modelVersions.id, currentId)).get() ?? null)
          : null;
        return { ...row, currentVersion: cv };
      });
    },

    get(id: string): ExerciseWithModel | null {
      const row = db.select().from(exercises).where(eq(exercises.id, id)).get();
      return row ? withModel(row) : null;
    },

    /** L'entraînement (actif ou archivé) créé depuis un texte de la bibliothèque, s'il existe. */
    getByLibraryItem(libraryItemId: string): ExerciseWithModel | null {
      const row = db
        .select()
        .from(exercises)
        .where(eq(exercises.libraryItemId, libraryItemId))
        .orderBy(desc(exercises.createdAt))
        .get();
      return row ? withModel(row) : null;
    },

    listActive(): ExerciseWithModel[] {
      return db
        .select()
        .from(exercises)
        .where(eq(exercises.status, 'active'))
        .orderBy(desc(exercises.createdAt))
        .all()
        .map(withModel);
    },

    listArchived(): ExerciseWithModel[] {
      return db
        .select()
        .from(exercises)
        .where(eq(exercises.status, 'archived'))
        .orderBy(desc(exercises.archivedAt))
        .all()
        .map(withModel);
    },

    listAll(): ExerciseWithModel[] {
      return db.select().from(exercises).orderBy(desc(exercises.createdAt)).all().map(withModel);
    },

    update(
      id: string,
      patch: Partial<
        Pick<
          Exercise,
          | 'title'
          | 'kicker'
          | 'repsPerSession'
          | 'remindersPerDay'
          | 'keepRecordings'
          | 'contextRaw'
          | 'contextPolished'
        >
      >,
    ): void {
      db.update(exercises)
        .set({ ...patch, updatedAt: deps.now() })
        .where(eq(exercises.id, id))
        .run();
    },

    archive(id: string): void {
      const t = deps.now();
      db.update(exercises)
        .set({ status: 'archived', archivedAt: t, updatedAt: t })
        .where(eq(exercises.id, id))
        .run();
    },

    restore(id: string): void {
      db.update(exercises)
        .set({ status: 'active', archivedAt: null, updatedAt: deps.now() })
        .where(and(eq(exercises.id, id), eq(exercises.status, 'archived')))
        .run();
    },

    /** Supprime l'entraînement (cascade BD) puis purge ses fichiers audio. */
    async delete(id: string): Promise<void> {
      const sessionIds = db
        .select({ id: sessions.id })
        .from(sessions)
        .where(eq(sessions.exerciseId, id))
        .all()
        .map((s) => s.id);
      const paths = sessionIds.length
        ? db
            .select({ p: takes.audioPath })
            .from(takes)
            .where(inArray(takes.sessionId, sessionIds))
            .all()
            .map((r) => r.p)
            .filter((p): p is string => !!p)
        : [];
      const modelPaths = db
        .select({ p: modelVersions.audioPath })
        .from(modelVersions)
        .where(eq(modelVersions.exerciseId, id))
        .all()
        .map((r) => r.p)
        .filter((p): p is string => !!p);
      db.delete(exercises).where(eq(exercises.id, id)).run();
      await deps.purgeAudio([...paths, ...modelPaths]);
    },
  };
}

export type ExerciseRepo = ReturnType<typeof makeExerciseRepo>;
