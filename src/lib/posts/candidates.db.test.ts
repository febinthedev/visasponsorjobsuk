import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { discovery_checks, jobs, social_post_jobs, social_posts } from "@/db/schema";
import { loadCandidates } from "./candidates";
import { inRollback, seedJobs, SLIDES } from "./fixtures/seed";

afterAll(async () => {
  await db.$client.end();
});

describe("loadCandidates", () => {
  it("gives everything that picking and the slides need, with the employer's brand name", async () => {
    await inRollback(async (tx) => {
      const posted_at = new Date(Date.now() - 86_400_000);
      const [id] = await seedJobs(tx, [{ posted_at, label_evidence: "We sponsor visas" }]);
      await tx.insert(discovery_checks).values({ system: "nhs_jobs", board_key: "zz-post-1", result: "matched", company_name: "ZZ Brand", checked_at: new Date() });
      const [{ sponsor_id }] = await tx.select().from(jobs).where(eq(jobs.id, id));
      expect(await loadCandidates(tx)).toEqual([
        {
          id, sponsor_id, title: "Staff Nurse 1", employer: "ZZ Brand", category: "healthcare", locations: ["Leeds"], salary_min: 30_000, salary_max: 40_000,
          employment_types: ["full_time"], posted: posted_at, apply_url: "https://example.com/1", system: "nhs_jobs", label_reason: "nhs_notice", label_evidence: "We sponsor visas", used: false,
        },
      ]);
    });
  });

  it("leaves out jobs that a viewer couldn't find, or that don't offer sponsorship", async () => {
    await inRollback(async (tx) => {
      const ids = await seedJobs(tx, [
        {},
        { closed_at: new Date() },
        { label: null, label_reason: null },
        { label: "open_to_all" },
        { posted_at: new Date(Date.now() - 100 * 86_400_000) },
        { channel_posted_at: null },
        { channel_withdrawn_at: new Date() },
      ]);
      expect((await loadCandidates(tx)).map((c) => c.id)).toEqual([ids[0]]);
    });
  });

  it("marks a job as used only while a post with it is marked as posted", async () => {
    await inRollback(async (tx) => {
      const [id] = await seedJobs(tx, [{}]);
      const used = async () => (await loadCandidates(tx))[0].used;
      const [post] = await tx.insert(social_posts).values({ kind: "round_up", design: "chat", field: "nursing", ...SLIDES }).returning();
      await tx.insert(social_post_jobs).values({ post_id: post.id, job_id: id, position: 1 });
      expect(await used()).toBe(false);
      await tx.update(social_posts).set({ posted_at: new Date() });
      expect(await used()).toBe(true);
      await tx.update(social_posts).set({ posted_at: null });
      expect(await used()).toBe(false);
    });
  });
});
