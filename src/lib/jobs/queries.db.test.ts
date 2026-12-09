import { afterAll, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { discovery_checks, job_sources, jobs, sponsors } from "@/db/schema";
import { DEFAULT_FILTERS, type Filters } from "./filters";
import { getJob, labelCounts, searchJobs, sourceCounts } from "./queries";

// When the tests ran on the live database, searches scanned the real jobs table: slower than
// Vitest's 5 s default when the whole suite ran.
vi.setConfig({ testTimeout: 60_000 });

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

const WORD = "zzqxvjob"; // made-up word, so only this test's jobs match the search
// labels: [] = every label (the site's default shows only Sponsorship offered).
const f = (extra: Partial<Filters> = {}): Filters => ({ ...DEFAULT_FILTERS, q: WORD, labels: [], ...extra });

const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
async function seed(tx: Tx) {
  const [s] = await tx
    .insert(sponsors)
    .values({ name: "ZZ QUERY CO LIMITED", name_normalised: "zz query co", town: "Testtown", rating: "a", routes: ["Skilled Worker"] })
    .returning({ id: sponsors.id });
  const [src] = await tx.insert(job_sources).values({ sponsor_id: s.id, system: "greenhouse", board_key: "zz-query-co" }).returning({ id: job_sources.id });
  await tx.insert(discovery_checks).values({ system: "greenhouse", board_key: "zz-query-co", result: "matched", company_name: "ZZ Query", checked_at: new Date() });
  const base = { source_id: src.id, sponsor_id: s.id, description_html: `<p>${WORD}</p>`, description_text: WORD, apply_url: "https://example.com", content_hash: "x", rules_version: "r-test", label_reason: "test" };
  const rows = await tx
    .insert(jobs)
    .values([
      { ...base, external_id: "1", title: `Data Engineer ${WORD}`, locations: ["London, UK"], label: "sponsorship_offered", category: "software_it", salary_min: 85000, salary_max: 105000, posted_at: daysAgo(13) },
      { ...base, external_id: "2", title: `Care Assistant ${WORD}`, locations: ["Leeds, UK"], label: "open_to_all", category: "healthcare", posted_at: daysAgo(8) },
      { ...base, external_id: "3", title: `Remote Engineer ${WORD}`, locations: ["United Kingdom"], is_remote: true, label: "sponsorship_offered", category: "software_it", posted_at: daysAgo(11) },
      { ...base, external_id: "4", title: `Unlabelled ${WORD}`, locations: ["London, UK"] }, // not labelled yet: never shown
      { ...base, external_id: "5", title: `Closed ${WORD}`, locations: ["London, UK"], label: "open_to_all", closed_at: new Date() }, // closed: never shown
      { ...base, external_id: "6", title: `Old ${WORD}`, locations: ["London, UK"], label: "sponsorship_offered", posted_at: daysAgo(100) }, // posted over 3 months ago: never shown (founder 2026-12-03)
    ])
    .returning({ id: jobs.id });
  return rows.map((r) => r.id);
}

describe("searchJobs", () => {
  it("lists live, labelled jobs, newest first, with the employer's brand name", async () => {
    await inRollback(async (tx) => {
      await seed(tx);
      const r = await searchJobs(tx, f());
      expect(r.total).toBe(3);
      expect(r.jobs.map((j) => j.title)).toEqual([`Care Assistant ${WORD}`, `Remote Engineer ${WORD}`, `Data Engineer ${WORD}`]);
      expect(r.jobs[2]).toMatchObject({ employer: "ZZ Query", locations: ["London, UK"], salary_min: 85000, label: "sponsorship_offered" });
    });
  });

  it("filters by label, category, salary, location and remote", async () => {
    await inRollback(async (tx) => {
      await seed(tx);
      const titles = async (extra: Partial<Filters>) => (await searchJobs(tx, f(extra))).jobs.map((j) => j.title.split(" ")[0]);
      expect(await titles({ labels: ["sponsorship_offered"] })).toEqual(["Remote", "Data"]);
      expect(await titles({ category: "healthcare" })).toEqual(["Care"]);
      expect(await titles({ salary: 60000 })).toEqual(["Data"]);
      expect(await titles({ location: "leeds" })).toEqual(["Care"]);
      expect(await titles({ remote: true })).toEqual(["Remote"]);
    });
  });

  // NHS jobs far outnumber the rest, so people can pick either (founder 2026-12-04).
  it("filters by where the job is advertised, and counts both", async () => {
    await inRollback(async (tx) => {
      await seed(tx);
      expect((await searchJobs(tx, f({ source: "employers" }))).total).toBe(3);
      expect((await searchJobs(tx, f({ source: "nhs" }))).total).toBe(0);
      await tx.update(job_sources).set({ system: "nhs_jobs" }).where(eq(job_sources.board_key, "zz-query-co"));
      expect((await searchJobs(tx, f({ source: "employers" }))).total).toBe(0);
      expect((await searchJobs(tx, f({ source: "nhs" }))).total).toBe(3);
      expect(await sourceCounts(tx, f({ source: "employers" }))).toEqual({ nhs: 3 });
    });
  });

  it("files Teaching Vacancies jobs under schools", async () => {
    await inRollback(async (tx) => {
      await seed(tx);
      await tx.update(job_sources).set({ system: "teaching_vacancies" }).where(eq(job_sources.board_key, "zz-query-co"));
      expect((await searchJobs(tx, f({ source: "schools" }))).total).toBe(3);
      expect((await searchJobs(tx, f({ source: "employers" }))).total).toBe(0);
      expect(await sourceCounts(tx, f({ source: "employers" }))).toEqual({ schools: 3 });
    });
  });

  // NHS jobs store only key facts, so the ad text doesn't name the employer.
  it("finds jobs by the employer's name", async () => {
    await inRollback(async (tx) => {
      await seed(tx);
      await tx.update(discovery_checks).set({ company_name: "Zzqxvtrust Hospitals" }).where(and(eq(discovery_checks.system, "greenhouse"), eq(discovery_checks.board_key, "zz-query-co")));
      expect((await searchJobs(tx, f({ q: "zzqxvtrust" }))).total).toBe(3);
      expect((await searchJobs(tx, f({ q: "zzqxvtrust engineer" }))).total).toBe(2);
    });
  });

  it("pages through results", async () => {
    await inRollback(async (tx) => {
      await seed(tx);
      const page2 = await searchJobs(tx, f({ page: 2 }), 2);
      expect(page2).toMatchObject({ total: 3 });
      expect(page2.jobs.map((j) => j.title.split(" ")[0])).toEqual(["Data"]);
    });
  });
});

describe("labelCounts", () => {
  it("counts jobs per label for the current search, ignoring the label filter itself", async () => {
    await inRollback(async (tx) => {
      await seed(tx);
      expect(await labelCounts(tx, f({ labels: ["open_to_all"] }))).toEqual({ sponsorship_offered: 2, open_to_all: 1 });
    });
  });
});

describe("getJob", () => {
  it("returns a live labelled job with its employer, and nothing for unlabelled or closed ones", async () => {
    await inRollback(async (tx) => {
      const [first, , , unlabelled, closed, old] = await seed(tx);
      expect(await getJob(tx, first)).toMatchObject({ title: `Data Engineer ${WORD}`, employer: "ZZ Query", legal_name: "ZZ QUERY CO LIMITED", system: "greenhouse" });
      // For the "Asks for" line (founder 2026-11-30).
      expect(await getJob(tx, first)).toHaveProperty("min_years_experience");
      expect(typeof (await getJob(tx, first))?.description_text).toBe("string");
      // The page shows key facts only, never the employer's full ad (founder 2026-12-03).
      expect(await getJob(tx, first)).not.toHaveProperty("description_html");
      expect(await getJob(tx, unlabelled)).toBeNull();
      expect(await getJob(tx, closed)).toBeNull();
      expect(await getJob(tx, old)).toBeNull();
    });
  });
});
