CREATE TABLE "sponsorship_checks" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "sponsorship_checks_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"text_hash" text NOT NULL,
	"check_version" text NOT NULL,
	"waiting_for" text,
	"batch_id" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"readings" jsonb DEFAULT '[]' NOT NULL,
	"result" text,
	"evidence" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "sponsorship_checks_text_hash_check_version_unique" UNIQUE("text_hash","check_version"),
	CONSTRAINT "sponsorship_checks_waiting_for_check" CHECK ("waiting_for" in ('haiku', 'sonnet')),
	CONSTRAINT "sponsorship_checks_result_check" CHECK ("result" in ('offered', 'not_offered', 'unclear', 'failed'))
);
--> statement-breakpoint
ALTER TABLE "sponsorship_checks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "channel_withdrawn_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "jobs" ADD COLUMN "check_hash" text;--> statement-breakpoint
CREATE INDEX "jobs_live_check_hash_idx" ON "jobs" ("check_hash") WHERE "closed_at" is null and "check_hash" is not null;--> statement-breakpoint
CREATE INDEX "sponsorship_checks_batch_idx" ON "sponsorship_checks" ("batch_id") WHERE "batch_id" is not null;--> statement-breakpoint
ALTER TABLE "runs" DROP CONSTRAINT "runs_kind_check", ADD CONSTRAINT "runs_kind_check" CHECK ("kind" in ('register', 'discovery', 'jobs', 'alerts', 'reminders', 'checks'));