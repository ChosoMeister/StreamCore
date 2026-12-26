ALTER TABLE "chapters" ADD COLUMN IF NOT EXISTS "group_label" text;
ALTER TABLE "chapters" ADD COLUMN IF NOT EXISTS "group_sort" integer DEFAULT 0 NOT NULL;
