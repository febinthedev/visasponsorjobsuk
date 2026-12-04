// Posts new Sponsorship offered jobs to the Telegram channel after each collection (founder
// 2026-11-30; only Sponsorship offered since 2026-12-01). A job is posted once: channel_posted_at
// records it, with the post's message ID so the post can be deleted later (founder 2026-12-01).
// NHS jobs go last, newest first: there are far more of them than places (2026-12-04).
// Other jobs go out oldest first, at most `limit` per run with a pause between them (Telegram allows about 20
// messages a minute in a channel); a failure stops the run and the rest wait for the next one.
import { and, asc, count, eq, isNull, sql } from "drizzle-orm";
import { job_sources, jobs } from "@/db/schema";
import { brand, fromJobs, recent, type Db } from "@/lib/jobs/queries";
import { jobPost, type PostJob } from "./job-post";

const isNhs = sql`(${job_sources.system} = 'nhs_jobs')`;

export type ChannelResult = { posted: number; waiting: number; error: string | null };

const dueAt = (now: Date) => and(isNull(jobs.closed_at), isNull(jobs.channel_posted_at), eq(jobs.label, "sponsorship_offered"), recent(now));

export async function postNewJobs(conn: Db, send: (html: string) => Promise<number>, now: Date, opts: { limit?: number; pauseMs?: number } = {}): Promise<ChannelResult> {
  const { limit = 20, pauseMs = 3_000 } = opts;
  const due = dueAt(now);
  const rows = (await fromJobs(conn, {
    id: jobs.id,
    title: jobs.title,
    employer: brand,
    locations: jobs.locations,
    is_remote: jobs.is_remote,
    salary_min: jobs.salary_min,
    salary_max: jobs.salary_max,
    employment_types: jobs.employment_types,
    contract_months: jobs.contract_months,
    hours_text: jobs.hours_text,
    apply_url: jobs.apply_url,
    label_evidence: jobs.label_evidence,
    description_text: jobs.description_text,
    min_years_experience: jobs.min_years_experience,
  })
    .where(due)
    .orderBy(isNhs, sql`case when ${isNhs} then ${jobs.posted_at} end desc`, asc(jobs.first_seen_at), asc(jobs.id))
    .limit(limit)) as (PostJob & { id: number })[];

  let posted = 0;
  let error: string | null = null;
  for (const row of rows) {
    if (posted > 0 && pauseMs > 0) await new Promise((r) => setTimeout(r, pauseMs));
    let messageId: number;
    try {
      messageId = await send(jobPost(row));
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      break;
    }
    await conn.update(jobs).set({ channel_posted_at: now, channel_message_id: messageId }).where(eq(jobs.id, row.id));
    posted++;
  }
  const [{ n }] = await conn.select({ n: count() }).from(jobs).where(due);
  return { posted, waiting: n, error };
}
