CREATE TABLE "library_catalogs" (
	"language" text PRIMARY KEY NOT NULL,
	"version" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "library_items" (
	"id" text PRIMARY KEY NOT NULL,
	"language" text NOT NULL,
	"position" integer NOT NULL,
	"status" text DEFAULT 'published' NOT NULL,
	"level" text NOT NULL,
	"theme" text NOT NULL,
	"accent" text NOT NULL,
	"title" text NOT NULL,
	"situation" text NOT NULL,
	"text" text NOT NULL,
	"translation" text NOT NULL,
	"key_phrase" text,
	"published_at" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "library_revisions" (
	"id" serial PRIMARY KEY NOT NULL,
	"item_id" text NOT NULL,
	"language" text NOT NULL,
	"action" text NOT NULL,
	"before" jsonb,
	"after" jsonb,
	"actor" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usage_counters" (
	"key" text PRIMARY KEY NOT NULL,
	"value" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idx_library_items_language_position" ON "library_items" USING btree ("language","position");--> statement-breakpoint
CREATE INDEX "idx_library_revisions_item" ON "library_revisions" USING btree ("item_id","created_at");