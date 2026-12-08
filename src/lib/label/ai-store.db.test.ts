import { afterAll, describe, expect, it, vi } from "vitest";
import { eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { job_sources, jobs, runs, sponsors, sponsorship_checks } from "@/db/schema";
import { CHECK_VERSION } from "./ai-check";
import {
  addChecks,
  adTexts,
  batchesInFlight,
  checksInBatch,
  checksToSend,
  liveJobIds,
  markSent,
  monthCost,
  releaseBatch,
  saveCheck,
  textsWithoutCheck,
  waitingCount,
  waitingWithAnswer,
} from "./ai-store";

vi.setConfig({ testTimeout: 60_000 });

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
class Rollback extends Error {}
async function inRollback(fn: (tx: Tx) => Promise<void>) {
  await expect(
    db.transaction(async (tx) => {
      // Real checks and jobs waiting for one would mix with the test's own: set them aside here.
      await tx.update(jobs).set({ check_hash: null }).where(isNotNull(jobs.check_hash));
      await tx.update(sponsorship_checks).set({ waiting_for: null, batch_id: null });
      await tx.delete(runs).where(eq(runs.kind, "checks"));
      await fn(tx);
      throw new Rollback();
    }),
  ).rejects.toBeInstanceOf(Rollback);
}
afterAll(async () => {
  await db.$client.end();
});

async function seed(tx: Tx, list: { title: string; text: string; hash: string | null; closed?: boolean; reason?: string }[]) {
  const [s] = await tx
    .insert(sponsors)
    .values({ name: "ZZ Check Co", name_normalised: "zz check co", town: "Testtown", rating: "a", routes: ["Skilled Worker"] })
    .returning({ id: sponsors.id });
  const [src] = await tx.insert(job_sources).values({ sponsor_id: s.id, system: "greenhouse", board_key: `zz-check-${s.id}` }).returning({ id: job_sources.id });
  const rows = await tx
    .insert(jobs)
    .values(
      list.map((j, i) => ({
        source_id: src.id, sponsor_id: s.id, external_id: String(i), title: j.title, description_html: j.text, description_text: j.text,
        apply_url: `https://example.com/${i}`, locations: ["London"], content_hash: String(i), check_hash: j.hash, closed_at: j.closed ? new Date() : null,
        label: j.reason ? "open_to_all" : null, label_reason: j.reason ?? null,
      })),
    )
    .returning({ id: jobs.id });
  return rows.map((r) => r.id);
}

describe("ai-store", () => {
  it("finds each live text that needs a check once, skipping checked texts and closed jobs", async () => {
    await inRollback(async (tx) => {
      await seed(tx, [
        { title: "Engineer", text: "We do sponsor visas!", hash: "h-shared" },
        { title: "Engineer", text: "We do sponsor visas!", hash: "h-shared" },
        { title: "Closed", text: "Visa sponsorship available.", hash: "h-closed", closed: true },
        { title: "Checked", text: "Visa sponsorship available.", hash: "h-checked" },
        { title: "Rules only", text: "Join us.", hash: null },
      ]);
      await tx.insert(sponsorship_checks).values({ text_hash: "h-checked", check_version: CHECK_VERSION, result: "offered" });
      await tx.insert(sponsorship_checks).values({ text_hash: "h-shared", check_version: "older", result: "offered" });

      expect(await textsWithoutCheck(tx, 10)).toEqual([
        { hash: "h-shared", title: "Engineer", description_text: "We do sponsor visas!", system: "greenhouse", rating: "a" },
      ]);
      expect(await textsWithoutCheck(tx, 0)).toEqual([]);
    });
  });

  it("adds each check once, waiting for its first model, and lists unsent ones of this version in order", async () => {
    await inRollback(async (tx) => {
      await addChecks(tx, [{ hash: "h1", first: "sonnet" }, { hash: "h2", first: "haiku" }]);
      await addChecks(tx, [{ hash: "h1", first: "haiku" }]);
      await tx.insert(sponsorship_checks).values({ text_hash: "h-old", check_version: "older", waiting_for: "haiku" });

      const due = await checksToSend(tx, 10);
      expect(due.map((c) => [c.text_hash, c.waiting_for, c.attempts, c.readings])).toEqual([
        ["h1", "sonnet", 0, []],
        ["h2", "haiku", 0, []],
      ]);
      expect(await checksToSend(tx, 1)).toHaveLength(1);
    });
  });

  it("tracks a batch from sending to its results, and releases what came back without a result", async () => {
    await inRollback(async (tx) => {
      await addChecks(tx, [{ hash: "h1", first: "haiku" }, { hash: "h2", first: "haiku" }]);
      const [a, b] = await checksToSend(tx, 10);
      await markSent(tx, [a.id, b.id], "batch-1");
      expect(await checksToSend(tx, 10)).toEqual([]);
      expect(await batchesInFlight(tx)).toEqual(["batch-1"]);
      expect([...(await checksInBatch(tx, "batch-1")).keys()].sort()).toEqual([a.id, b.id].sort());

      await saveCheck(tx, a.id, { waiting_for: null, batch_id: null, result: "not_offered", finished_at: new Date() });
      await releaseBatch(tx, "batch-1");
      expect(await batchesInFlight(tx)).toEqual([]);
      expect((await checksToSend(tx, 10)).map((c) => c.id)).toEqual([b.id]);
    });
  });

  it("counts the checks of this version still waiting for an answer, sent or not", async () => {
    await inRollback(async (tx) => {
      await addChecks(tx, [{ hash: "h1", first: "haiku" }, { hash: "h2", first: "sonnet" }, { hash: "h3", first: "haiku" }]);
      const [a, b] = await checksToSend(tx, 10);
      await markSent(tx, [a.id], "batch-1");
      await saveCheck(tx, b.id, { waiting_for: null, result: "offered" });
      await tx.insert(sponsorship_checks).values({ text_hash: "h-old", check_version: "older", waiting_for: "haiku" });
      expect(await waitingCount(tx)).toBe(2);
    });
  });

  it("gives the text sent for each fingerprint, from any job that has it", async () => {
    await inRollback(async (tx) => {
      await seed(tx, [
        { title: "Engineer", text: "We do sponsor visas!", hash: "h1" },
        { title: "Closed", text: "Visa sponsorship available.", hash: "h2", closed: true },
      ]);
      expect(await adTexts(tx, ["h1", "h2", "h-missing"])).toEqual(
        new Map([
          ["h1", "Job title: Engineer\n\nWe do sponsor visas!"],
          ["h2", "Job title: Closed\n\nVisa sponsorship available."],
        ]),
      );
    });
  });

  it("lists the live jobs that have a text", async () => {
    await inRollback(async (tx) => {
      const [open, , other] = await seed(tx, [
        { title: "A", text: "x", hash: "h1" },
        { title: "B", text: "x", hash: "h1", closed: true },
        { title: "C", text: "y", hash: "h2" },
      ]);
      expect(await liveJobIds(tx, ["h1"])).toEqual([open]);
      expect((await liveJobIds(tx, ["h1", "h2"])).sort()).toEqual([open, other].sort());
      expect(await liveJobIds(tx, [])).toEqual([]);
    });
  });

  // A collection run labelling at the same moment can overwrite a fresh answer with "waiting":
  // the next check run repairs it.
  it("lists the live jobs still shown as waiting though their text has an answer of this version", async () => {
    await inRollback(async (tx) => {
      const [stuck] = await seed(tx, [
        { title: "Stuck", text: "x", hash: "h-answered", reason: "awaiting_check" },
        { title: "Closed", text: "x", hash: "h-answered", reason: "awaiting_check", closed: true },
        { title: "Still waiting", text: "y", hash: "h-waiting", reason: "awaiting_check" },
        { title: "Older answer", text: "z", hash: "h-older", reason: "awaiting_check" },
        { title: "No check yet", text: "w", hash: "h-none", reason: "awaiting_check" },
        { title: "Settled", text: "x", hash: "h-answered", reason: "ai_offered" },
      ]);
      await tx.insert(sponsorship_checks).values([
        { text_hash: "h-answered", check_version: CHECK_VERSION, result: "offered" },
        { text_hash: "h-waiting", check_version: CHECK_VERSION, waiting_for: "haiku" },
        { text_hash: "h-older", check_version: "older", result: "offered" },
      ]);
      expect(await waitingWithAnswer(tx)).toEqual([stuck]);
    });
  });

  it("adds up this month's check runs only", async () => {
    await inRollback(async (tx) => {
      const now = new Date("2026-12-08T12:00:00Z");
      await tx.insert(runs).values([
        { kind: "checks", started_at: new Date("2026-12-01T00:30:00Z"), stats: { cost: 1.25 } },
        { kind: "checks", started_at: new Date("2026-12-08T09:15:00Z"), stats: { cost: 0.25 } },
        { kind: "checks", started_at: new Date("2026-11-30T23:15:00Z"), stats: { cost: 9 } },
        { kind: "jobs", started_at: new Date("2026-12-08T06:30:00Z"), stats: { cost: 5 } },
        { kind: "checks", started_at: new Date("2026-12-08T10:15:00Z"), stats: {} },
      ]);
      expect(await monthCost(tx, now)).toBeCloseTo(1.5);
    });
  });
});
