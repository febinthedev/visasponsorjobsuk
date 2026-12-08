import { afterAll, describe, expect, it } from "vitest";
import { eq, inArray, like } from "drizzle-orm";
import { db } from "@/db";
import { job_sources, jobs, sponsors, sponsorship_checks } from "@/db/schema";
import { CHECK_VERSION, fingerprint } from "./ai-check";
import { LABELLER_VERSION } from "./label-job";
import { labelJobs } from "./store";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
class Rollback extends Error {}
async function inRollback(fn: (tx: Tx) => Promise<void>) {
  await expect(
    db.transaction(async (tx) => {
      await fn(tx);
      throw new Rollback();
    }),
  ).rejects.toBeInstanceOf(Rollback);
}
afterAll(async () => {
  await db.$client.end();
});

async function addJobs(tx: Tx, rating: string, ads: { title: string; text: string }[]) {
  const [s] = await tx
    .insert(sponsors)
    .values({ name: `ZZ Label Co ${rating}`, name_normalised: `zz label co ${rating}`, town: "Testtown", rating, routes: ["Skilled Worker"] })
    .returning({ id: sponsors.id });
  const [src] = await tx.insert(job_sources).values({ sponsor_id: s.id, system: "greenhouse", board_key: `zz-label-${s.id}` }).returning({ id: job_sources.id });
  const rows = await tx
    .insert(jobs)
    .values(
      ads.map((a, i) => ({
        source_id: src.id, sponsor_id: s.id, external_id: String(i), title: a.title, description_html: a.text, description_text: a.text,
        apply_url: "https://example.com", locations: ["London"], content_hash: String(i),
      })),
    )
    .returning({ id: jobs.id });
  return rows.map((r) => r.id);
}
const stored = (tx: Tx, ids: number[]) => tx.select().from(jobs).where(inArray(jobs.id, ids)).orderBy(jobs.id);

describe("labelJobs", () => {
  it("labels unlabelled jobs, storing what it read and why", async () => {
    await inRollback(async (tx) => {
      const ids = await addJobs(tx, "a", [
        { title: "Software Engineer", text: "Salary: £60,000 per annum" },
        { title: "Software Engineer", text: "We do sponsor visas!" },
        { title: "Software Engineer", text: "We do not sponsor visas." },
      ]);
      const now = new Date("2026-11-28T12:00:00Z");
      const r = await labelJobs(tx, now, { jobIds: ids });
      // The offer waits for the AI check (design 2026-12-08 §7).
      expect(r).toMatchObject({ labelled: 3, by_label: { open_to_all: 3 } });

      const [a, b, c] = await stored(tx, ids);
      expect(a).toMatchObject({ label: "open_to_all", label_reason: "no_offer", salary_min: 60000, rules_version: LABELLER_VERSION, labelled_at: now, category: "software_it" });
      expect(b).toMatchObject({ label: "open_to_all", label_reason: "awaiting_check", check_hash: fingerprint("Job title: Software Engineer\n\nWe do sponsor visas!") });
      expect(c).toMatchObject({ label: "open_to_all", label_reason: "sponsorship_denied" });
    });
  });

  it("uses the stored AI answer for the job's text, and keeps a confirmed job green", async () => {
    await inRollback(async (tx) => {
      const [id] = await addJobs(tx, "a", [{ title: "Software Engineer", text: "We do sponsor visas!" }]);
      const hash = fingerprint("Job title: Software Engineer\n\nWe do sponsor visas!");
      await tx.insert(sponsorship_checks).values({ text_hash: hash, check_version: CHECK_VERSION, result: "offered", evidence: "We do sponsor visas!" });
      // An answer from an older check version doesn't count (design 2026-12-08 §8).
      await tx.insert(sponsorship_checks).values({ text_hash: hash, check_version: "older", result: "not_offered" });
      await labelJobs(tx, new Date(), { jobIds: [id] });
      expect((await stored(tx, [id]))[0]).toMatchObject({ label: "sponsorship_offered", label_reason: "ai_offered", label_evidence: "We do sponsor visas!", check_hash: hash });
    });
  });

  it("reads NHS Jobs ads by their own rules", async () => {
    await inRollback(async (tx) => {
      const ids = await addJobs(tx, "a", [{ title: "Staff Nurse", text: "This role may be eligible for visa sponsorship." }]);
      await tx.update(job_sources).set({ system: "nhs_jobs" }).where(like(job_sources.board_key, "zz-label-%"));
      await labelJobs(tx, new Date(), { jobIds: ids });
      expect((await stored(tx, ids))[0].label).toBe("open_to_all");
    });
  });

  it("uses the employer's licence rating", async () => {
    await inRollback(async (tx) => {
      const ids = await addJobs(tx, "b", [{ title: "Software Engineer", text: "We do sponsor visas!" }]);
      await labelJobs(tx, new Date(), { jobIds: ids });
      expect((await stored(tx, ids))[0]).toMatchObject({ label: "open_to_all", label_reason: "employer_not_a_rated" });
    });
  });

  // Changing LABELLER_VERSION relabels every live job at the next collection.
  it("leaves jobs labelled by this labeller version alone, and relabels those labelled by an older one", async () => {
    await inRollback(async (tx) => {
      const ids = await addJobs(tx, "a", [{ title: "Software Engineer", text: "Salary: £60,000 per annum" }]);
      await labelJobs(tx, new Date("2026-11-28"), { jobIds: ids });
      expect((await labelJobs(tx, new Date("2026-11-29"), { jobIds: ids })).labelled).toBe(0);
      await tx.update(jobs).set({ rules_version: "r-da16d18e" }).where(inArray(jobs.id, ids)); // the last rule set's version
      expect((await labelJobs(tx, new Date("2026-11-30"), { jobIds: ids })).labelled).toBe(1);
      expect((await stored(tx, ids))[0]).toMatchObject({ rules_version: LABELLER_VERSION, labelled_at: new Date("2026-11-30") });
    });
  });

  it("relabels every live job when asked (after a change to the labeller's own code)", async () => {
    await inRollback(async (tx) => {
      const ids = await addJobs(tx, "a", [{ title: "Software Engineer", text: "Salary: £60,000 per annum" }]);
      await labelJobs(tx, new Date("2026-11-28"), { jobIds: ids });
      expect((await labelJobs(tx, new Date("2026-11-29"), { jobIds: ids, all: true })).labelled).toBe(1);
    });
  });

  it("skips closed jobs", async () => {
    await inRollback(async (tx) => {
      const ids = await addJobs(tx, "a", [{ title: "Software Engineer", text: "" }]);
      await tx.update(jobs).set({ closed_at: new Date() }).where(eq(jobs.id, ids[0]));
      expect((await labelJobs(tx, new Date(), { jobIds: ids })).labelled).toBe(0);
    });
  });
});
