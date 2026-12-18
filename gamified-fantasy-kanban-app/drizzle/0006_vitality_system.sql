CREATE TABLE IF NOT EXISTS "vitality_days" (
  "date" text PRIMARY KEY NOT NULL,
  "timezone" text DEFAULT 'Europe/Paris' NOT NULL,
  "day_started" boolean DEFAULT false NOT NULL,
  "sleep_hours" real,
  "sleep_quality" text,
  "water_ml" integer DEFAULT 0 NOT NULL,
  "water_target_ml" integer DEFAULT 2000 NOT NULL,
  "focus_level" text,
  "habit_checks" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "caffeine_events" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "medication_events" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "started_at" timestamp with time zone,
  "ended_at" timestamp with time zone,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

-- Repair partially-created tables as well. CREATE TABLE IF NOT EXISTS alone
-- does not add columns when a table with this name already exists.
ALTER TABLE "vitality_days" ADD COLUMN IF NOT EXISTS "date" text;
ALTER TABLE "vitality_days" ADD COLUMN IF NOT EXISTS "timezone" text DEFAULT 'Europe/Paris' NOT NULL;
ALTER TABLE "vitality_days" ADD COLUMN IF NOT EXISTS "day_started" boolean DEFAULT false NOT NULL;
ALTER TABLE "vitality_days" ADD COLUMN IF NOT EXISTS "sleep_hours" real;
ALTER TABLE "vitality_days" ADD COLUMN IF NOT EXISTS "sleep_quality" text;
ALTER TABLE "vitality_days" ADD COLUMN IF NOT EXISTS "water_ml" integer DEFAULT 0 NOT NULL;
ALTER TABLE "vitality_days" ADD COLUMN IF NOT EXISTS "water_target_ml" integer DEFAULT 2000 NOT NULL;
ALTER TABLE "vitality_days" ADD COLUMN IF NOT EXISTS "focus_level" text;
ALTER TABLE "vitality_days" ADD COLUMN IF NOT EXISTS "habit_checks" jsonb DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE "vitality_days" ADD COLUMN IF NOT EXISTS "caffeine_events" jsonb DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE "vitality_days" ADD COLUMN IF NOT EXISTS "medication_events" jsonb DEFAULT '[]'::jsonb NOT NULL;
ALTER TABLE "vitality_days" ADD COLUMN IF NOT EXISTS "started_at" timestamp with time zone;
ALTER TABLE "vitality_days" ADD COLUMN IF NOT EXISTS "ended_at" timestamp with time zone;
ALTER TABLE "vitality_days" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
