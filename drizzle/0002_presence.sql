CREATE TABLE "presence" (
	"user_id" uuid NOT NULL,
	"day" text NOT NULL,
	"minutes" integer DEFAULT 1 NOT NULL,
	"last_minute" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "brand_name" SET DEFAULT 'Orchid Pharmed';--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "accent_color" SET DEFAULT '#003b8e';--> statement-breakpoint
ALTER TABLE "presence" ADD CONSTRAINT "presence_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "presence_user_day_idx" ON "presence" USING btree ("user_id","day");