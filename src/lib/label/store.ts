// Database side of labelling: load the active rule set and occupation index, then label every live
// job that needs it — new jobs, edited jobs (collection clears their label) and, when the active
// rule set changes, every job labelled under the old one.
import { and, eq, inArray, isNull, ne, or } from "drizzle-orm";
import { db } from "@/db";
import { jobs, occupation_titles, occupations, rule_sets, sponsors } from "@/db/schema";
import { labelJob, type LabelContext } from "./label-job";
import { buildOccupationIndex } from "./occupation";

type Db = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function loadLabelContext(conn: Db = db): Promise<LabelContext> {
  const [active] = await conn.select().from(rule_sets).where(eq(rule_sets.is_active, true));
  if (!active) throw new Error("No active rule set: run npm run rules:import -- --apply first");
  const occs = await conn
    .select({ soc_code: occupations.soc_code, is_eligible: occupations.is_eligible, going_rate: occupations.going_rate, new_entrant_going_rate: occupations.new_entrant_going_rate })
    .from(occupations);
  const titles = await conn.select({ title_normalised: occupation_titles.title_normalised, soc_code: occupation_titles.soc_code }).from(occupation_titles);
  return {
    version: active.version,
    rules: { general_threshold: active.general_threshold, new_entrant_threshold: active.new_entrant_threshold },
    index: buildOccupationIndex(occs, titles),
  };
}

export type LabelStats = { labelled: number; by_label: Record<string, number>; by_reason: Record<string, number> };

// all: relabel every live job, e.g. after a change to the labeller's own code (rules_version only
// tracks the rule set, not the code).
export async function labelJobs(conn: Db, ctx: LabelContext, now: Date, opts: { jobIds?: number[]; all?: boolean } = {}): Promise<LabelStats> {
  const due = await conn
    .select({ id: jobs.id, title: jobs.title, description_text: jobs.description_text, listed_salary: jobs.listed_salary, rating: sponsors.rating, routes: sponsors.routes })
    .from(jobs)
    .innerJoin(sponsors, eq(sponsors.id, jobs.sponsor_id))
    .where(
      and(
        isNull(jobs.closed_at),
        opts.all ? undefined : or(isNull(jobs.label), isNull(jobs.rules_version), ne(jobs.rules_version, ctx.version)),
        opts.jobIds ? inArray(jobs.id, opts.jobIds) : undefined,
      ),
    );

  const stats: LabelStats = { labelled: 0, by_label: {}, by_reason: {} };
  for (const job of due) {
    const fields = labelJob(job, { rating: job.rating, routes: job.routes }, ctx);
    await conn.update(jobs).set({ ...fields, labelled_at: now }).where(eq(jobs.id, job.id));
    stats.labelled++;
    stats.by_label[fields.label] = (stats.by_label[fields.label] ?? 0) + 1;
    stats.by_reason[fields.label_reason] = (stats.by_reason[fields.label_reason] ?? 0) + 1;
  }
  return stats;
}
