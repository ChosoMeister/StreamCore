ALTER TABLE "settings" ALTER COLUMN "locale_default" SET DEFAULT 'en';
--> statement-breakpoint
UPDATE "settings" SET "locale_default" = 'en', "theme" = 'light' WHERE "id" = 1;
