ALTER TABLE "jobs" DROP CONSTRAINT "jobs_soc_code_occupations_soc_code_fkey";--> statement-breakpoint
ALTER TABLE "occupation_titles" DROP CONSTRAINT "occupation_titles_soc_code_occupations_soc_code_fkey";--> statement-breakpoint
DROP TABLE "occupation_titles";--> statement-breakpoint
DROP TABLE "occupations";--> statement-breakpoint
DROP TABLE "rule_sets";--> statement-breakpoint
DROP INDEX "jobs_soc_code_index";--> statement-breakpoint
ALTER TABLE "jobs" DROP COLUMN "soc_code";