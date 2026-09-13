import { asc, eq, max } from 'drizzle-orm';

import { exercises, modelVersions, type ModelOrigin, type ModelVersion } from '../schema';
import type { Db, RepoDeps } from '../types';

export function makeModelVersionRepo(db: Db, deps: RepoDeps) {
  return {
    listByExercise(exerciseId: string): ModelVersion[] {
      return db
        .select()
        .from(modelVersions)
        .where(eq(modelVersions.exerciseId, exerciseId))
        .orderBy(asc(modelVersions.version))
        .all();
    },

    /** Ajoute une version (numéro suivant) et la rend courante si demandé. */
    add(
      exerciseId: string,
      v: {
        text: string;
        origin: ModelOrigin;
        instruction?: string | null;
        estimatedSeconds: number;
      },
      makeCurrent = true,
    ): ModelVersion {
      const last = db
        .select({ m: max(modelVersions.version) })
        .from(modelVersions)
        .where(eq(modelVersions.exerciseId, exerciseId))
        .get();
      const id = deps.newId();
      db.insert(modelVersions)
        .values({
          id,
          exerciseId,
          version: (last?.m ?? 0) + 1,
          origin: v.origin,
          instruction: v.instruction ?? null,
          text: v.text,
          estimatedSeconds: v.estimatedSeconds,
          createdAt: deps.now(),
        })
        .run();
      if (makeCurrent) this.setCurrent(exerciseId, id);
      return db.select().from(modelVersions).where(eq(modelVersions.id, id)).get()!;
    },

    /** Mémorise le chemin de l'audio synthétisé (cache TTS) d'une version. */
    setAudioPath(versionId: string, audioPath: string | null): void {
      db.update(modelVersions).set({ audioPath }).where(eq(modelVersions.id, versionId)).run();
    },

    setCurrent(exerciseId: string, versionId: string): void {
      db.update(exercises)
        .set({ currentVersionId: versionId, updatedAt: deps.now() })
        .where(eq(exercises.id, exerciseId))
        .run();
    },
  };
}

export type ModelVersionRepo = ReturnType<typeof makeModelVersionRepo>;
