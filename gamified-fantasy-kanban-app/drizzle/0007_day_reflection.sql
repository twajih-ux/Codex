ALTER TABLE "vitality_days" ADD COLUMN IF NOT EXISTS "day_reflection" jsonb;
ALTER TABLE "vitality_days" ADD COLUMN IF NOT EXISTS "day_report" text;
