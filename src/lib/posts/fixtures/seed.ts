import { expect } from "vitest";
import { db } from "@/db";
import { job_sources, jobs, sponsors } from "@/db/schema";
import type { Db } from "@/lib/jobs/queries";
import type { PostFacts } from "../types";

// Runs a test in a transaction that's always undone, starting with no employers and so no jobs.
// Safe because tests can only reach the local database (src/test/setup.ts).
class Rollback extends Error {}
export async function inRollback(fn: (tx: Db) => Promise<void>) {
  await expect(
    db.transaction(async (tx) => {
      await tx.delete(sponsors);
      await fn(tx);
      throw new Rollback();
    }),
  ).rejects.toBeInstanceOf(Rollback);
}

// Slides and a caption, for a post that only needs to have some.
export const SLIDES: { facts: PostFacts; caption: string } = {
  facts: { kind: "weekly_numbers", total: 0, towns: [], from: "2026-12-10", to: "2026-12-16", credit: false },
  caption: "A caption",
};

const TOWNS = ["Leeds", "York", "Bristol", "Derby", "Exeter", "Norwich", "Cardiff", "Swansea", "Oxford", "Lincoln", "Preston", "Luton", "Dundee", "Durham"];
type JobRow = typeof jobs.$inferInsert;

// Puts jobs that fit a post in the local test database: one for each change given, each from its
// own employer and town, the first one newest. Returns their IDs in order.
export async function seedJobs(tx: Db, changes: Partial<JobRow>[], tag = "zz-post"): Promise<number[]> {
  const ids: number[] = [];
  for (const [i, change] of changes.entries()) {
    const [sponsor] = await tx.insert(sponsors).values({ name: `${tag} Trust ${i + 1}`, name_normalised: `${tag} trust ${i + 1}`, rating: "a" }).returning();
    const [source] = await tx.insert(job_sources).values({ sponsor_id: sponsor.id, system: "nhs_jobs", board_key: `${tag}-${i + 1}` }).returning();
    const [job] = await tx
      .insert(jobs)
      .values({
        source_id: source.id, sponsor_id: sponsor.id, external_id: "1", title: `Staff Nurse ${i + 1}`, description_html: "", description_text: "",
        apply_url: `https://example.com/${i + 1}`, locations: [TOWNS[i % TOWNS.length]], category: "healthcare", salary_min: 30_000 + i * 1000, salary_max: 40_000 + i * 1000,
        employment_types: ["full_time"], label: "sponsorship_offered", label_reason: "nhs_notice", posted_at: new Date(Date.now() - i * 60_000), channel_posted_at: new Date(), content_hash: "x", ...change,
      })
      .returning();
    ids.push(job.id);
  }
  return ids;
}
export const times = (n: number): Partial<JobRow>[] => Array.from({ length: n }, () => ({}));
