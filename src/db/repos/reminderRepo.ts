import { eq } from 'drizzle-orm';

import { exercises, reminders, type Reminder } from '../schema';
import type { Db, RepoDeps } from '../types';

export interface ActiveReminder extends Reminder {
  exerciseTitle: string;
  repsPerSession: number;
}

export function makeReminderRepo(db: Db, deps: RepoDeps) {
  return {
    listByExercise(exerciseId: string): Reminder[] {
      return db.select().from(reminders).where(eq(reminders.exerciseId, exerciseId)).all();
    },

    /** Remplace toutes les heures d'un entraînement. */
    replaceForExercise(exerciseId: string, times: string[]): Reminder[] {
      return db.transaction((tx) => {
        tx.delete(reminders).where(eq(reminders.exerciseId, exerciseId)).run();
        for (const time of times) {
          tx.insert(reminders).values({ id: deps.newId(), exerciseId, timeOfDay: time }).run();
        }
        tx.update(exercises)
          .set({ updatedAt: deps.now() })
          .where(eq(exercises.id, exerciseId))
          .run();
        return tx.select().from(reminders).where(eq(reminders.exerciseId, exerciseId)).all();
      });
    },

    /** Rappels des entraînements actifs uniquement (ceux à planifier). */
    listActive(): ActiveReminder[] {
      return db
        .select({
          id: reminders.id,
          exerciseId: reminders.exerciseId,
          timeOfDay: reminders.timeOfDay,
          notificationId: reminders.notificationId,
          exerciseTitle: exercises.title,
          repsPerSession: exercises.repsPerSession,
        })
        .from(reminders)
        .innerJoin(exercises, eq(exercises.id, reminders.exerciseId))
        .where(eq(exercises.status, 'active'))
        .all();
    },

    setNotificationId(id: string, notificationId: string | null): void {
      db.update(reminders).set({ notificationId }).where(eq(reminders.id, id)).run();
    },
  };
}

export type ReminderRepo = ReturnType<typeof makeReminderRepo>;
