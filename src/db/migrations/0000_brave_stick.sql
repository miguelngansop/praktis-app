CREATE TABLE `exercises` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`kicker` text NOT NULL,
	`kind` text DEFAULT 'other' NOT NULL,
	`language` text NOT NULL,
	`accent` text NOT NULL,
	`voice` text NOT NULL,
	`context_raw` text NOT NULL,
	`context_polished` text,
	`current_version_id` text,
	`reps_per_session` integer DEFAULT 5 NOT NULL,
	`reminders_per_day` integer DEFAULT 2 NOT NULL,
	`keep_recordings` integer DEFAULT true NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_exercises_status` ON `exercises` (`status`,`updated_at`);--> statement-breakpoint
CREATE TABLE `model_versions` (
	`id` text PRIMARY KEY NOT NULL,
	`exercise_id` text NOT NULL,
	`version` integer NOT NULL,
	`origin` text NOT NULL,
	`instruction` text,
	`text` text NOT NULL,
	`estimated_seconds` integer NOT NULL,
	`audio_path` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_model_versions_exercise_version` ON `model_versions` (`exercise_id`,`version`);--> statement-breakpoint
CREATE TABLE `reminders` (
	`id` text PRIMARY KEY NOT NULL,
	`exercise_id` text NOT NULL,
	`time_of_day` text NOT NULL,
	`notification_id` text,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `uq_reminders_exercise_time` ON `reminders` (`exercise_id`,`time_of_day`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`exercise_id` text NOT NULL,
	`model_version_id` text NOT NULL,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	`planned_reps` integer NOT NULL,
	`completed_reps` integer DEFAULT 0 NOT NULL,
	`feeling` integer,
	`trigger` text DEFAULT 'manual' NOT NULL,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`model_version_id`) REFERENCES `model_versions`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "chk_sessions_feeling" CHECK("sessions"."feeling" IS NULL OR "sessions"."feeling" BETWEEN 1 AND 5)
);
--> statement-breakpoint
CREATE INDEX `idx_sessions_exercise` ON `sessions` (`exercise_id`,`started_at`);--> statement-breakpoint
CREATE TABLE `settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`target_language` text DEFAULT 'en' NOT NULL,
	`accent` text DEFAULT 'en-US' NOT NULL,
	`voice` text DEFAULT 'female' NOT NULL,
	`voice_custom` text,
	`theme` text DEFAULT 'dark' NOT NULL,
	`notifications_on` integer DEFAULT true NOT NULL,
	`device_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "chk_settings_singleton" CHECK("settings"."id" = 1)
);
--> statement-breakpoint
CREATE TABLE `takes` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`index_in_session` integer NOT NULL,
	`duration_ms` integer NOT NULL,
	`audio_path` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_takes_session` ON `takes` (`session_id`,`index_in_session`);