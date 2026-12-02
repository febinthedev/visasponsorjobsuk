ALTER TABLE "profiles" DROP CONSTRAINT "profiles_birth_month_check";--> statement-breakpoint
ALTER TABLE "sponsors" DROP CONSTRAINT "sponsors_company_number_status_check";--> statement-breakpoint
DROP INDEX "sponsors_company_number_index";--> statement-breakpoint
ALTER TABLE "jobs" DROP COLUMN "hours_per_week";--> statement-breakpoint
ALTER TABLE "profiles" DROP COLUMN "birth_month";--> statement-breakpoint
ALTER TABLE "sponsors" DROP COLUMN "company_number";--> statement-breakpoint
ALTER TABLE "sponsors" DROP COLUMN "company_number_status";--> statement-breakpoint
ALTER TABLE "sponsors" DROP COLUMN "company_checked_at";--> statement-breakpoint
ALTER TABLE "runs" DROP CONSTRAINT "runs_kind_check", ADD CONSTRAINT "runs_kind_check" CHECK ("kind" in ('register', 'discovery', 'jobs', 'alerts', 'reminders'));