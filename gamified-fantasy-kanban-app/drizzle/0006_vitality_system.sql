CREATE TABLE IF NOT EXISTS "vitality_days" (
  "date" text PRIMARY KEY NOT NULL,
  "timezone" text DEFAULT 'Europe/Paris' NOT NULL,
  "day_started" boolean DEFAULT false NOT NULL,
  "sleep_hours" real,
  "sleep_quality" text,
  "water_ml" integer DEFAULT 0 NOT NULL,
  "water_target_ml" integer DEFAULT 2000 NOT NULL,
  "focus_level" text,
  "caffeine_events" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "medication_events" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "started_at" timestamp with time zone,
  "ended_at" timestamp with time zone,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "vitality_days" ADD COLUMN IF NOT EXISTS "habit_checks" jsonb DEFAULT '[]'::jsonb NOT NULL;
