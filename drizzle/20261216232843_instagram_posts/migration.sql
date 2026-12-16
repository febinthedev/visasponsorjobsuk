CREATE TABLE "social_post_jobs" (
	"post_id" bigint,
	"job_id" bigint,
	"position" integer NOT NULL,
	CONSTRAINT "social_post_jobs_pkey" PRIMARY KEY("post_id","job_id"),
	CONSTRAINT "social_post_jobs_post_id_position_unique" UNIQUE("post_id","position")
);
--> statement-breakpoint
ALTER TABLE "social_post_jobs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "social_posts" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "social_posts_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"platform" text DEFAULT 'instagram' NOT NULL,
	"kind" text NOT NULL,
	"design" text NOT NULL,
	"field" text,
	"place" text,
	"skipped_job_ids" bigint[] DEFAULT '{}'::bigint[] NOT NULL,
	"facts" jsonb,
	"caption" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"posted_at" timestamp with time zone,
	CONSTRAINT "social_posts_platform_check" CHECK ("platform" in ('instagram')),
	CONSTRAINT "social_posts_kind_check" CHECK ("kind" in ('round_up', 'weekly_numbers')),
	CONSTRAINT "social_posts_design_check" CHECK ("design" in ('name_badge', 'landing', 'chat')),
	CONSTRAINT "social_posts_field_check" CHECK (("kind" = 'round_up') = ("field" is not null)),
	CONSTRAINT "social_posts_slides_check" CHECK (("facts" is null) = ("caption" is null) and ("posted_at" is null or "facts" is not null))
);
--> statement-breakpoint
ALTER TABLE "social_posts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "social_post_jobs_job_id_index" ON "social_post_jobs" ("job_id");--> statement-breakpoint
ALTER TABLE "social_post_jobs" ADD CONSTRAINT "social_post_jobs_post_id_social_posts_id_fkey" FOREIGN KEY ("post_id") REFERENCES "social_posts"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "social_post_jobs" ADD CONSTRAINT "social_post_jobs_job_id_jobs_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE CASCADE;