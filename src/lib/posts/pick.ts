// Chooses the jobs for a round-up (design §6).
import { byTown, inTown } from "./counts";
import { FIELDS, inField, type FieldKey } from "./fields";
import { sameTown, townsOf } from "./places";
import { isSuitable } from "./suitable";
import type { Candidate } from "./types";

export const JOBS_PER_POST = 6;

type Ask = { field: FieldKey; place: string | null; skip: readonly number[] };

// The best job to add to the ones already chosen: a new employer first, then a new town (unless the
// post is about one town), then a short title, then the newest. The ID settles ties, so the same
// jobs always give the same post.
function best(pool: Candidate[], chosen: Candidate[], place: string | null): Candidate | null {
  const score = (job: Candidate) => {
    const towns = townsOf(job.locations);
    const sharesTown = (other: Candidate) => townsOf(other.locations).some((t) => towns.some((u) => sameTown(t, u)));
    return [
      chosen.filter((c) => c.sponsor_id === job.sponsor_id).length,
      place ? 0 : chosen.filter(sharesTown).length,
      job.title.length <= 45 ? 0 : 1,
      -job.posted.getTime(),
      job.id,
    ];
  };
  const scored = pool.map((job) => ({ job, score: score(job) }));
  scored.sort((a, b) => {
    const i = a.score.findIndex((v, i) => v !== b.score[i]);
    return a.score[i] - b.score[i];
  });
  return scored[0]?.job ?? null;
}

const poolFor = (candidates: Candidate[], { field, place, skip }: Ask) =>
  candidates.filter((j) => !skip.includes(j.id) && inField(j, field) && isSuitable(j) && (!place || inTown(j, place)));

// For step 2: how many suitable jobs the post's field and place have, and how many of them a swap
// could still bring in (not in the post now, and never swapped out of it).
export function room(candidates: Candidate[], { field, place, skip, keep }: Ask & { keep: readonly number[] }) {
  const pool = poolFor(candidates, { field, place, skip: [] });
  return { pool: pool.length, spare: pool.filter((j) => !skip.includes(j.id) && !keep.includes(j.id)).length };
}

export function pickJobs(candidates: Candidate[], ask: Ask): Candidate[] {
  const pool = poolFor(candidates, ask);
  const chosen: Candidate[] = [];
  while (chosen.length < JOBS_PER_POST) {
    const next = best(pool.filter((j) => !chosen.includes(j)), chosen, ask.place);
    if (!next) break;
    chosen.push(next);
  }
  return chosen;
}

// A swap: the best job to join the ones kept. The caller adds every job swapped out to `skip`.
export function nextJob(candidates: Candidate[], ask: Ask & { keep: Candidate[] }): Candidate | null {
  const kept = ask.keep.map((j) => j.id);
  return best(poolFor(candidates, ask).filter((j) => !kept.includes(j.id)), ask.keep, ask.place);
}

export const byPay = (jobs: Candidate[]) => [...jobs].sort((a, b) => b.salary_min! - a.salary_min!);

// What the page offers: fields with enough jobs for a post, and the towns in each with enough jobs
// from at least three employers.
export function choices(candidates: Candidate[]) {
  const suitable = candidates.filter(isSuitable);
  return FIELDS.map(({ key, name }) => {
    const jobs = suitable.filter((j) => inField(j, key));
    const towns = byTown(jobs)
      .filter((t) => t.jobs.length >= JOBS_PER_POST && new Set(t.jobs.map((j) => j.sponsor_id)).size >= 3)
      .map((t) => ({ name: t.name, n: t.jobs.length }));
    return { key, name, n: jobs.length, towns };
  }).filter((f) => (f.key === "any" ? f.towns.length > 0 : f.n >= JOBS_PER_POST));
}
