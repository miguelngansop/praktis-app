/**
 * Schéma SQLite de Praktis (PRD §7). Source de vérité pour drizzle-kit ; les migrations
 * générées vivent dans ./migrations et sont appliquées au démarrage.
 */
import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const EXERCISE_KINDS = [
  'pitch',
  'interview',
  'pronunciation',
  'presentation',
  'other',
] as const;
export type ExerciseKind = (typeof EXERCISE_KINDS)[number];

export const VOICES = ['female', 'male', 'custom'] as const;
export type Voice = (typeof VOICES)[number];

export const MODEL_ORIGINS = ['ai_initial', 'ai_modified', 'manual'] as const;
export type ModelOrigin = (typeof MODEL_ORIGINS)[number];

export const SESSION_TRIGGERS = ['manual', 'reminder'] as const;

export const settings = sqliteTable(
  'settings',
  {
    id: integer('id').primaryKey(),
    targetLanguage: text('target_language').notNull().default('en'),
    accent: text('accent').notNull().default('en-US'),
    voice: text('voice', { enum: VOICES }).notNull().default('female'),
    voiceCustom: text('voice_custom'),
    theme: text('theme', { enum: ['dark', 'light', 'system'] })
      .notNull()
      .default('dark'),
    notificationsOn: integer('notifications_on', { mode: 'boolean' }).notNull().default(true),
    deviceId: text('device_id').notNull(),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [check('chk_settings_singleton', sql`${t.id} = 1`)],
);

export const exercises = sqliteTable(
  'exercises',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    kicker: text('kicker').notNull(),
    kind: text('kind', { enum: EXERCISE_KINDS }).notNull().default('other'),
    language: text('language').notNull(),
    accent: text('accent').notNull(),
    voice: text('voice').notNull(),
    contextRaw: text('context_raw').notNull(),
    contextPolished: text('context_polished'),
    currentVersionId: text('current_version_id'),
    /** Durée maximale demandée pour le modèle, en secondes (le modèle vise en dessous). */
    targetSeconds: integer('target_seconds').notNull().default(30),
    repsPerSession: integer('reps_per_session').notNull().default(5),
    remindersPerDay: integer('reminders_per_day').notNull().default(2),
    keepRecordings: integer('keep_recordings', { mode: 'boolean' }).notNull().default(true),
    status: text('status', { enum: ['active', 'archived'] })
      .notNull()
      .default('active'),
    archivedAt: integer('archived_at'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [index('idx_exercises_status').on(t.status, t.updatedAt)],
);

export const modelVersions = sqliteTable(
  'model_versions',
  {
    id: text('id').primaryKey(),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    origin: text('origin', { enum: MODEL_ORIGINS }).notNull(),
    instruction: text('instruction'),
    text: text('text').notNull(),
    estimatedSeconds: integer('estimated_seconds').notNull(),
    audioPath: text('audio_path'),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [uniqueIndex('uq_model_versions_exercise_version').on(t.exerciseId, t.version)],
);

export const reminders = sqliteTable(
  'reminders',
  {
    id: text('id').primaryKey(),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'cascade' }),
    timeOfDay: text('time_of_day').notNull(),
    notificationId: text('notification_id'),
  },
  (t) => [uniqueIndex('uq_reminders_exercise_time').on(t.exerciseId, t.timeOfDay)],
);

export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'cascade' }),
    modelVersionId: text('model_version_id')
      .notNull()
      .references(() => modelVersions.id),
    startedAt: integer('started_at').notNull(),
    endedAt: integer('ended_at'),
    plannedReps: integer('planned_reps').notNull(),
    completedReps: integer('completed_reps').notNull().default(0),
    feeling: integer('feeling'),
    trigger: text('trigger', { enum: SESSION_TRIGGERS }).notNull().default('manual'),
  },
  (t) => [
    index('idx_sessions_exercise').on(t.exerciseId, t.startedAt),
    check('chk_sessions_feeling', sql`${t.feeling} IS NULL OR ${t.feeling} BETWEEN 1 AND 5`),
  ],
);

export const takes = sqliteTable(
  'takes',
  {
    id: text('id').primaryKey(),
    sessionId: text('session_id')
      .notNull()
      .references(() => sessions.id, { onDelete: 'cascade' }),
    indexInSession: integer('index_in_session').notNull(),
    durationMs: integer('duration_ms').notNull(),
    audioPath: text('audio_path'),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [index('idx_takes_session').on(t.sessionId, t.indexInSession)],
);

export type Settings = typeof settings.$inferSelect;
export type Exercise = typeof exercises.$inferSelect;
export type NewExercise = typeof exercises.$inferInsert;
export type ModelVersion = typeof modelVersions.$inferSelect;
export type NewModelVersion = typeof modelVersions.$inferInsert;
export type Reminder = typeof reminders.$inferSelect;
export type Session = typeof sessions.$inferSelect;
export type Take = typeof takes.$inferSelect;
export type Feeling = 1 | 2 | 3 | 4 | 5;
