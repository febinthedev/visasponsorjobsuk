// Database side of labelling: label every live job that needs it — new jobs, edited jobs
// (collection clears their label) and, when LABELLER_VERSION changes, every job labelled by an
// older version. Ads the rules can't settle alone use the AI check's stored answer for their text.
import { and, eq, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { job_sources, jobs, sponsors } from "@/db/schema";
import { checkForJob } from "./ai-check";
import { storedAnswers } from "./ai-store";
import { LABELLER_VERSION, labelJob } from "./label-job";

type Db = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

// Labels are written this many jobs per statement: a labeller version change relabels every live
// job (about 21,000), and one statement per job took over 45 minutes from GitHub (2026-12-08).
const BATCH = 500;

export type LabelStats = { labelled: number; by_label: Record<string, number>; by_reason: Record<string, number> };

// all: relabel every live job, even those labelled by this version.
export async function labelJobs(conn: Db, now: Date, opts: { jobIds?: number[]; all?: boolean } = {}): Promise<LabelStats> {
  const due = await conn
    .select({ id: jobs.id, title: jobs.title, description_text: jobs.description_text, listed_salary: jobs.listed_salary, system: job_sources.system, rating: sponsors.rating })
    .from(jobs)
    .innerJoin(sponsors, eq(sponsors.id, jobs.sponsor_id))
    .innerJoin(job_sources, eq(job_sources.id, jobs.source_id))
    .where(
      and(
        isNull(jobs.closed_at),
        opts.all ? undefined : or(isNull(jobs.label), isNull(jobs.rules_version), ne(jobs.rules_version, LABELLER_VERSION)),
        opts.jobIds ? inArray(jobs.id, opts.jobIds) : undefined,
      ),
    );

  // The AI check's final answers for these jobs' texts.
  const answers = await storedAnswers(conn, [...new Set(due.map((j) => checkForJob(j, { rating: j.rating })?.hash).filter((h): h is string => !!h))]);

  const stats: LabelStats = { labelled: 0, by_label: {}, by_reason: {} };
  const labelled = due.map((job) => ({ id: job.id, fields: labelJob(job, { rating: job.rating }, (h) => answers.get(h) ?? null) }));
  for (let i = 0; i < labelled.length; i += BATCH) {
    const batch = labelled.slice(i, i + BATCH);
    const columns = Object.keys(batch[0].fields);
    // One JSON text parameter per batch, read with the jobs table's own column types
    // (::text::jsonb: sending it typed as jsonb makes the driver JSON-encode the string a second time).
    await conn.execute(sql`
      update jobs set ${sql.join(columns.map((c) => sql`${sql.identifier(c)} = v.${sql.identifier(c)}`), sql`, `)}, labelled_at = ${now}
      from jsonb_populate_recordset(null::jobs, ${JSON.stringify(batch.map((j) => ({ id: j.id, ...j.fields })))}::text::jsonb) as v
      where jobs.id = v.id`);
  }
  for (const { fields } of labelled) {
    stats.labelled++;
    stats.by_label[fields.label] = (stats.by_label[fields.label] ?? 0) + 1;
    stats.by_reason[fields.label_reason] = (stats.by_reason[fields.label_reason] ?? 0) + 1;
  }
  return stats;
}
