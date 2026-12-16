// Saves Instagram posts and changes their jobs (design §5 and §8). A function that can't do what it
// was asked gives false (or null) and changes nothing.
import { and, desc, eq, gt, inArray, isNotNull, isNull, max } from "drizzle-orm";
import { social_post_jobs, social_posts } from "@/db/schema";
import type { Db } from "@/lib/jobs/queries";
import { loadCandidates, loadPostJobs } from "./candidates";
import { numbersFacts, roundUpFacts, slideJob } from "./facts";
import type { FieldKey } from "./fields";
import { JOBS_PER_POST, nextJob, pickJobs } from "./pick";
import { DESIGNS, type Candidate, type Design, type SlideJob } from "./types";
import { caption } from "./words";

type Ask = { kind: "round_up"; design: Design; field: FieldKey; place: string | null } | { kind: "weekly_numbers"; design: Design };

// Gives the new post's ID, or null when there aren't enough jobs for it.
export async function startPost(conn: Db, ask: Ask): Promise<number | null> {
  const candidates = await loadCandidates(conn);
  if (ask.kind === "weekly_numbers") {
    const facts = numbersFacts(candidates, new Date());
    if (facts.towns.length < 5) return null; // Landing says "These five places have the most"
    const [post] = await conn.insert(social_posts).values({ ...ask, facts, caption: caption(facts) }).returning();
    return post.id;
  }
  const picked = pickJobs(candidates, { ...ask, skip: [] });
  if (picked.length < JOBS_PER_POST) return null;
  return conn.transaction(async (tx) => {
    const [post] = await tx.insert(social_posts).values(ask).returning();
    await tx.insert(social_post_jobs).values(picked.map((job, i) => ({ post_id: post.id, job_id: job.id, position: i + 1 })));
    return post.id;
  });
}

// A round-up that can still change. It's locked until the transaction ends, so two taps at the same
// moment take turns, and the second one sees what the first one did.
async function lockRoundUp(tx: Db, postId: number) {
  const [post] = await tx
    .select()
    .from(social_posts)
    .where(and(eq(social_posts.id, postId), eq(social_posts.kind, "round_up"), isNull(social_posts.posted_at)))
    .for("update");
  return post && { ...post, field: post.field! };
}
type RoundUp = NonNullable<Awaited<ReturnType<typeof lockRoundUp>>>;

async function writeSlides(tx: Db, post: RoundUp, candidates: Candidate[], jobs: Candidate[]) {
  const facts = roundUpFacts(candidates, jobs, post.field, post.place);
  await tx.update(social_posts).set({ facts, caption: caption(facts) }).where(eq(social_posts.id, post.id));
}

// Takes these jobs out of the post and fills every empty place with the next best job. A place is
// also empty when its job has been deleted. Finished slides and their caption are made again.
export const swapJobs = (conn: Db, postId: number, jobIds: number[]): Promise<boolean> =>
  conn.transaction(async (tx) => {
    const post = await lockRoundUp(tx, postId);
    if (!post) return false;
    const before = await loadPostJobs(tx, postId);
    const out = before.filter((job) => jobIds.includes(job.id)).map((job) => job.id);
    const kept = before.filter((job) => !out.includes(job.id));
    const empty = Array.from({ length: JOBS_PER_POST }, (_, i) => i + 1).filter((position) => !kept.some((job) => job.position === position));
    if (!empty.length) return true;
    if (post.facts && kept.some((job) => !job.fits)) return false;

    const skip = [...post.skipped_job_ids, ...out];
    const candidates = await loadCandidates(tx);
    const chosen: Candidate[] = [...kept];
    for (let i = 0; i < empty.length; i++) {
      const next = nextJob(candidates, { field: post.field, place: post.place, skip, keep: chosen });
      if (!next) return false;
      chosen.push(next);
    }

    await tx.update(social_posts).set({ skipped_job_ids: skip }).where(eq(social_posts.id, postId));
    if (out.length) await tx.delete(social_post_jobs).where(and(eq(social_post_jobs.post_id, postId), inArray(social_post_jobs.job_id, out)));
    await tx.insert(social_post_jobs).values(chosen.slice(kept.length).map((job, i) => ({ post_id: postId, job_id: job.id, position: empty[i] })));
    if (post.facts) await writeSlides(tx, post, candidates, chosen);
    return true;
  });

// Replaces all six, while the jobs are still being checked.
export const pickAgain = (conn: Db, postId: number): Promise<boolean> =>
  conn.transaction(async (tx) => {
    const post = await lockRoundUp(tx, postId);
    if (!post || post.facts) return false;
    const skip = [...post.skipped_job_ids, ...(await loadPostJobs(tx, postId)).map((job) => job.id)];
    const picked = pickJobs(await loadCandidates(tx), { field: post.field, place: post.place, skip });
    if (picked.length < JOBS_PER_POST) return false;
    await tx.update(social_posts).set({ skipped_job_ids: skip }).where(eq(social_posts.id, postId));
    await tx.delete(social_post_jobs).where(eq(social_post_jobs.post_id, postId));
    await tx.insert(social_post_jobs).values(picked.map((job, i) => ({ post_id: postId, job_id: job.id, position: i + 1 })));
    return true;
  });

// Copies what the slides show into the post and writes its caption. Gives false while a job is gone.
export const makeSlides = (conn: Db, postId: number): Promise<boolean> =>
  conn.transaction(async (tx) => {
    const post = await lockRoundUp(tx, postId);
    if (!post) return false;
    if (post.facts) return true; // a second tap mustn't undo the caption's edits
    const jobs = await loadPostJobs(tx, postId);
    if (jobs.length < JOBS_PER_POST || jobs.some((job) => !job.fits)) return false;
    await writeSlides(tx, post, await loadCandidates(tx), jobs);
    return true;
  });

const finished = (postId: number) => and(eq(social_posts.id, postId), isNotNull(social_posts.facts));

export async function saveCaption(conn: Db, postId: number, caption: string) {
  await conn.update(social_posts).set({ caption }).where(finished(postId));
}

export async function markPosted(conn: Db, postId: number) {
  await conn.update(social_posts).set({ posted_at: new Date() }).where(and(finished(postId), isNull(social_posts.posted_at)));
}

export async function unmarkPosted(conn: Db, postId: number) {
  await conn.update(social_posts).set({ posted_at: null }).where(eq(social_posts.id, postId));
}

// A post with its jobs as they are now. `gone` names the ones that can't be in it any more: closed,
// deleted, off the channel, or changed so that they don't fit a slide.
export async function getPost(conn: Db, postId: number) {
  const [post] = await conn.select().from(social_posts).where(eq(social_posts.id, postId));
  if (!post) return null;
  const rows = await loadPostJobs(conn, postId);
  const jobs = rows.map((job) => ({ ...slideJob(job), apply_url: job.apply_url }));
  const shown: SlideJob[] = post.facts?.kind === "round_up" ? post.facts.jobs : jobs;
  const gone = shown.filter(({ id }) => !rows.some((job) => job.id === id && job.fits)).map(({ id, title }) => ({ id, title }));
  return { ...post, jobs, gone };
}
export type Post = NonNullable<Awaited<ReturnType<typeof getPost>>>;

// The newest post started in the last 7 days and not marked as posted, to carry on with.
export async function unfinishedPost(conn: Db): Promise<number | null> {
  const weekAgo = new Date(Date.now() - 7 * 86_400_000);
  const [post] = await conn
    .select({ id: social_posts.id })
    .from(social_posts)
    .where(and(isNull(social_posts.posted_at), gt(social_posts.created_at, weekAgo)))
    .orderBy(desc(social_posts.created_at))
    .limit(1);
  return post?.id ?? null;
}

// The design that has waited longest, so the three take turns: never posted first, then the one posted longest ago.
export async function suggestedDesign(conn: Db): Promise<Design> {
  const rows = await conn
    .select({ design: social_posts.design, last: max(social_posts.posted_at) })
    .from(social_posts)
    .where(isNotNull(social_posts.posted_at))
    .groupBy(social_posts.design);
  const last = (design: Design) => rows.find((row) => row.design === design)?.last?.getTime() ?? 0;
  return [...DESIGNS].sort((a, b) => last(a) - last(b))[0];
}
