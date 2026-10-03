import { and, asc, desc, eq, isNull, lt, sql } from 'drizzle-orm';

import { exercises, sessions, takes, type Feeling, type Session, type Take } from '../schema';
import type { Db, RepoDeps } from '../types';

const STALE_MS = 24 * 60 * 60 * 1000;

export interface SessionWithTakes extends Session {
  takes: Take[];
}

export interface ExerciseStats {
  sessionCount: number;
  totalReps: number;
  lastSession: Session | null;
  /** Ressentis des sessions terminées, de la plus ancienne à la plus récente. */
  feelings: number[];
}

export function makeSessionRepo(db: Db, deps: RepoDeps) {
  function takesOf(sessionId: string): Take[] {
    return db
      .select()
      .from(takes)
      .where(eq(takes.sessionId, sessionId))
      .orderBy(asc(takes.indexInSession))
      .all();
  }

  return {
    /** Ouvre une session ; réutilise la session en cours de l'entraînement s'il y en a une. */
    start(exerciseId: string, trigger: 'manual' | 'reminder' = 'manual'): SessionWithTakes {
      const open = db
        .select()
        .from(sessions)
        .where(and(eq(sessions.exerciseId, exerciseId), isNull(sessions.feeling)))
        .orderBy(desc(sessions.startedAt))
        .get();
      if (open) return { ...open, takes: takesOf(open.id) };
      const ex = db.select().from(exercises).where(eq(exercises.id, exerciseId)).get();
      if (!ex?.currentVersionId) throw new Error('Entraînement introuvable ou sans modèle');
      const id = deps.newId();
      db.insert(sessions)
        .values({
          id,
          exerciseId,
          modelVersionId: ex.currentVersionId,
          startedAt: deps.now(),
          plannedReps: ex.repsPerSession,
          trigger,
        })
        .run();
      return { ...db.select().from(sessions).where(eq(sessions.id, id)).get()!, takes: [] };
    },

    get(id: string): SessionWithTakes | null {
      const s = db.select().from(sessions).where(eq(sessions.id, id)).get();
      return s ? { ...s, takes: takesOf(id) } : null;
    },

    addTake(sessionId: string, t: { durationMs: number; audioPath: string | null }): Take {
      return db.transaction((tx) => {
        const s = tx.select().from(sessions).where(eq(sessions.id, sessionId)).get();
        if (!s) throw new Error('Session introuvable');
        const id = deps.newId();
        tx.insert(takes)
          .values({
            id,
            sessionId,
            indexInSession: s.completedReps + 1,
            durationMs: t.durationMs,
            audioPath: t.audioPath,
            createdAt: deps.now(),
          })
          .run();
        tx.update(sessions)
          .set({ completedReps: s.completedReps + 1 })
          .where(eq(sessions.id, sessionId))
          .run();
        return tx.select().from(takes).where(eq(takes.id, id)).get()!;
      });
    },

    /** Retire la dernière prise d'une session (« Reprendre ») ; renvoie-la pour purger son audio. */
    removeLastTake(sessionId: string): Take | null {
      return db.transaction((tx) => {
        const last = tx
          .select()
          .from(takes)
          .where(eq(takes.sessionId, sessionId))
          .orderBy(desc(takes.indexInSession))
          .get();
        if (!last) return null;
        tx.delete(takes).where(eq(takes.id, last.id)).run();
        tx.update(sessions)
          .set({ completedReps: sql`max(0, ${sessions.completedReps} - 1)` })
          .where(eq(sessions.id, sessionId))
          .run();
        return last;
      });
    },

    complete(sessionId: string, feeling: Feeling): Session {
      const t = deps.now();
      db.transaction((tx) => {
        tx.update(sessions).set({ feeling, endedAt: t }).where(eq(sessions.id, sessionId)).run();
        const s = tx
          .select({ ex: sessions.exerciseId })
          .from(sessions)
          .where(eq(sessions.id, sessionId))
          .get();
        if (s) tx.update(exercises).set({ updatedAt: t }).where(eq(exercises.id, s.ex)).run();
      });
      return db.select().from(sessions).where(eq(sessions.id, sessionId)).get()!;
    },

    /**
     * Supprime les sessions jamais notées et vieilles de plus de 24 h, puis purge leurs audios ;
     * renvoie le nombre de sessions supprimées. Lecture et suppressions dans une transaction : un
     * arrêt en cours de route (app tuée, erreur) ne laisse pas une partie des sessions supprimées
     * sans que leurs audios soient connus. Les fichiers ne sont purgés qu'après validation.
     */
    async abandonStale(): Promise<number> {
      const cutoff = deps.now() - STALE_MS;
      const { count, paths } = db.transaction((tx) => {
        const stale = tx
          .select({ id: sessions.id })
          .from(sessions)
          .where(and(isNull(sessions.feeling), lt(sessions.startedAt, cutoff)))
          .all();
        const audio: string[] = [];
        for (const s of stale) {
          const rows = tx
            .select({ audioPath: takes.audioPath })
            .from(takes)
            .where(eq(takes.sessionId, s.id))
            .all();
          for (const tk of rows) if (tk.audioPath) audio.push(tk.audioPath);
          tx.delete(sessions).where(eq(sessions.id, s.id)).run();
        }
        return { count: stale.length, paths: audio };
      });
      if (!count) return 0;
      await deps.purgeAudio(paths);
      return count;
    },

    /** Sessions terminées, de la plus récente à la plus ancienne. */
    listByExercise(exerciseId: string): SessionWithTakes[] {
      return db
        .select()
        .from(sessions)
        .where(and(eq(sessions.exerciseId, exerciseId), sql`${sessions.feeling} IS NOT NULL`))
        .orderBy(desc(sessions.startedAt))
        .all()
        .map((s) => ({ ...s, takes: takesOf(s.id) }));
    },

    statsByExercise(exerciseId: string): ExerciseStats {
      const rows = db
        .select()
        .from(sessions)
        .where(and(eq(sessions.exerciseId, exerciseId), sql`${sessions.feeling} IS NOT NULL`))
        .orderBy(asc(sessions.startedAt))
        .all();
      return {
        sessionCount: rows.length,
        totalReps: rows.reduce((a, s) => a + s.completedReps, 0),
        lastSession: rows.at(-1) ?? null,
        feelings: rows.map((s) => s.feeling as number),
      };
    },

    /** Total de répétitions enregistrées, tous entraînements. */
    totalReps(): number {
      const r = db
        .select({ n: sql<number>`coalesce(sum(${sessions.completedReps}), 0)` })
        .from(sessions)
        .where(sql`${sessions.feeling} IS NOT NULL`)
        .get();
      return Number(r?.n ?? 0);
    },
  };
}

export type SessionRepo = ReturnType<typeof makeSessionRepo>;
