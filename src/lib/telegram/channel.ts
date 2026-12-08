// Posts new Sponsorship offered jobs to the Telegram channel after each collection (founder
// 2026-11-30; only Sponsorship offered since 2026-12-01). A job is posted once: channel_posted_at
// records it, with the post's message ID so the post can be deleted later (founder 2026-12-01).
// NHS jobs go last, newest first: there are far more of them, so a run may end before the oldest (2026-12-04).
// Other jobs go out oldest first. Every waiting job is posted (founder 2026-12-05), with a pause between
// posts (Telegram allows about 20 messages a minute in a channel) until the deadline, if one is given;
// a failure stops the run. Jobs not posted wait for the next run. Each job is claimed before it is
// sent, so a run posting at the same time (collection, or the hourly sponsorship check) can't post it too.
import { and, asc, count, eq, isNull, sql } from "drizzle-orm";
import { job_sources, jobs } from "@/db/schema";
import { brand, fromJobs, recent, type Db } from "@/lib/jobs/queries";
import { jobPost, type PostJob } from "./job-post";

const isNhs = sql`(${job_sources.system} = 'nhs_jobs')`;

export type ChannelResult = { posted: number; waiting: number; error: string | null };

const dueAt = (now: Date) => and(isNull(jobs.closed_at), isNull(jobs.channel_posted_at), eq(jobs.label, "sponsorship_offered"), recent(now));

export async function postNewJobs(conn: Db, send: (html: string) => Promise<number>, now: Date, opts: { limit?: number; pauseMs?: number; deadline?: number } = {}): Promise<ChannelResult> {
  // 3.5 s apart: about 16 a minute, under Telegram's limit even over a long run.
  const { limit, pauseMs = 3_500, deadline = Infinity } = opts;
  const due = dueAt(now);
  const query = fromJobs(conn, {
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
    .$dynamic();
  const rows = (await (limit === undefined ? query : query.limit(limit))) as (PostJob & { id: number })[];

  let posted = 0;
  let error: string | null = null;
  for (const row of rows) {
    if (Date.now() >= deadline) break;
    const [claimed] = await conn.update(jobs).set({ channel_posted_at: now }).where(and(eq(jobs.id, row.id), isNull(jobs.channel_posted_at))).returning({ id: jobs.id });
    if (!claimed) continue;
    if (posted > 0 && pauseMs > 0) await new Promise((r) => setTimeout(r, pauseMs));
    let messageId: number;
    try {
      messageId = await send(jobPost(row));
    } catch (e) {
      // Not posted after all: release it for the next run.
      await conn.update(jobs).set({ channel_posted_at: null }).where(eq(jobs.id, row.id));
      error = e instanceof Error ? e.message : String(e);
      break;
    }
    await conn.update(jobs).set({ channel_message_id: messageId }).where(eq(jobs.id, row.id));
    posted++;
  }
  const [{ n }] = await conn.select({ n: count() }).from(jobs).where(due);
  return { posted, waiting: n, error };
}
