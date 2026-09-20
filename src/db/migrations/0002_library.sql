CREATE TABLE `library_items` (
	`id` text PRIMARY KEY NOT NULL,
	`language` text NOT NULL,
	`accent` text NOT NULL,
	`level` text NOT NULL,
	`theme` text NOT NULL,
	`title` text NOT NULL,
	`situation` text NOT NULL,
	`text` text NOT NULL,
	`translation` text NOT NULL,
	`key_phrase` text,
	`seconds` integer NOT NULL,
	`published_at` text NOT NULL,
	`catalog_version` integer NOT NULL,
	`position` integer NOT NULL,
	`fetched_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_library_items_language_level` ON `library_items` (`language`,`level`,`position`);--> statement-breakpoint
ALTER TABLE `exercises` ADD `source` text DEFAULT 'own' NOT NULL;--> statement-breakpoint
ALTER TABLE `exercises` ADD `library_item_id` text;--> statement-breakpoint
CREATE INDEX `idx_exercises_library_item` ON `exercises` (`library_item_id`);--> statement-breakpoint
ALTER TABLE `settings` ADD `library_level` text DEFAULT 'A2' NOT NULL;