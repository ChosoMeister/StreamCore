CREATE TABLE "daily_plays" (
	"day" timestamp with time zone NOT NULL,
	"user_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"active_ms" bigint NOT NULL,
	"plays" integer NOT NULL,
	"first_at" timestamp with time zone NOT NULL,
	"last_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "report_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner" uuid NOT NULL,
	"filters" jsonb NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"created" timestamp with time zone DEFAULT now() NOT NULL,
	"claimed" timestamp with time zone,
	"result" "bytea"
);
--> statement-breakpoint
CREATE TABLE "rollup_state" (
	"id" integer PRIMARY KEY NOT NULL,
	"zone" text NOT NULL,
	"cutoff" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "daily_plays" ADD CONSTRAINT "daily_plays_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_plays" ADD CONSTRAINT "daily_plays_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "report_jobs" ADD CONSTRAINT "report_jobs_owner_users_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "daily_plays_key" ON "daily_plays" USING btree ("user_id","item_id","day");--> statement-breakpoint
CREATE INDEX "daily_plays_day" ON "daily_plays" USING btree ("day");--> statement-breakpoint
CREATE UNIQUE INDEX "one_pending_export" ON "report_jobs" USING btree ("owner") WHERE status IN ('queued','running');
--> statement-breakpoint
-- Only historical corrections can affect completed days. Serialize them with the worker.
CREATE FUNCTION invalidate_play_rollup() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE affected timestamptz;
BEGIN
  affected := CASE WHEN TG_OP='DELETE' THEN OLD.started_at
                   WHEN TG_OP='INSERT' THEN NEW.started_at
                   ELSE least(OLD.started_at,NEW.started_at) END;
  IF affected < clock_timestamp() - interval '24 hours' THEN
    PERFORM pg_advisory_xact_lock(80411237);
    UPDATE rollup_state SET cutoff=date_trunc('day',affected,zone)
      WHERE id=1 AND cutoff>affected;
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER invalidate_play_rollup AFTER INSERT OR UPDATE OR DELETE ON plays
FOR EACH ROW EXECUTE FUNCTION invalidate_play_rollup();
