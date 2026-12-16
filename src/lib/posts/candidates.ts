// The one query behind every post: the jobs that can be in one, or be counted in one.
import { and, eq, isNotNull, isNull, sql } from "drizzle-orm";
import { job_sources, jobs, social_post_jobs, social_posts } from "@/db/schema";
import { brand, fromJobs, newest, recent, type Db } from "@/lib/jobs/queries";
import { isSuitable } from "./suitable";
import type { Candidate } from "./types";

// A live Sponsorship offered job that a viewer can find, on the site and on the Telegram channel.
const findable = () =>
  and(isNull(jobs.closed_at), eq(jobs.label, "sponsorship_offered"), recent(), isNotNull(jobs.channel_posted_at), isNull(jobs.channel_withdrawn_at))!;

const COLUMNS = {
  id: jobs.id,
  sponsor_id: jobs.sponsor_id,
  title: jobs.title,
  employer: brand,
  category: jobs.category,
  locations: jobs.locations,
  salary_min: jobs.salary_min,
  salary_max: jobs.salary_max,
  employment_types: jobs.employment_types,
  posted: sql<Date>`${newest}`.mapWith((v) => new Date(v)),
  apply_url: jobs.apply_url,
  system: job_sources.system,
  label_reason: jobs.label_reason,
  label_evidence: jobs.label_evidence,
  // Already in a post marked as posted.
  used: sql<boolean>`exists (select 1 from ${social_post_jobs} join ${social_posts} on ${social_posts.id} = ${social_post_jobs.post_id}
    where ${social_post_jobs.job_id} = ${jobs.id} and ${social_posts.posted_at} is not null)`,
};

export const loadCandidates = async (conn: Db) => (await fromJobs(conn, COLUMNS).where(findable())) as Candidate[];

// A post's jobs in the order the page lists them, whatever has happened to them since they were
// picked. `fits`: the job could still be picked today, leaving aside that a post has used it.
export type PostJob = Candidate & { position: number; fits: boolean };
export async function loadPostJobs(conn: Db, postId: number): Promise<PostJob[]> {
  const rows = await fromJobs(conn, { ...COLUMNS, position: social_post_jobs.position, findable: sql<boolean>`${findable()}` })
    .innerJoin(social_post_jobs, eq(social_post_jobs.job_id, jobs.id))
    .where(eq(social_post_jobs.post_id, postId))
    .orderBy(social_post_jobs.position);
  return (rows as (Candidate & { position: number; findable: boolean | null })[]).map(({ findable, ...job }) => ({
    ...job,
    fits: findable === true && isSuitable({ ...job, used: false }),
  }));
}
