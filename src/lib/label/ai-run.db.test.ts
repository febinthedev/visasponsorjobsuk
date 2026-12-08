import { afterAll, describe, expect, it, vi } from "vitest";
import { eq, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { job_sources, jobs, runs, sponsors, sponsorship_checks } from "@/db/schema";
import { CHECK_VERSION, MODELS, type BatchResult, type Stage } from "./ai-check";
import type { BatchClient, BatchRequest } from "./ai-client";
import { emptyStats, runCheck } from "./ai-run";
import { labelJobs } from "./store";
import { readSponsorship } from "./sponsorship";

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

const now = new Date("2026-12-08T12:00:00Z");
const fast = { sleep: async () => {} };

// A-rated employer's jobs on a careers board, labelled (so they have their check fingerprint).
async function seed(tx: Tx, texts: string[]) {
  const [s] = await tx
    .insert(sponsors)
    .values({ name: "ZZ Run Co", name_normalised: "zz run co", town: "Testtown", rating: "a", routes: ["Skilled Worker"] })
    .returning({ id: sponsors.id });
  const [src] = await tx.insert(job_sources).values({ sponsor_id: s.id, system: "greenhouse", board_key: `zz-run-${s.id}` }).returning({ id: job_sources.id });
  const rows = await tx
    .insert(jobs)
    .values(texts.map((t, i) => ({ source_id: src.id, sponsor_id: s.id, external_id: String(i), title: "Software Engineer", description_html: t, description_text: t, apply_url: `https://example.com/${i}`, locations: ["London"], content_hash: String(i) })))
    .returning({ id: jobs.id });
  const ids = rows.map((r) => r.id);
  await labelJobs(tx, now, { jobIds: ids });
  return ids;
}
const job = async (tx: Tx, id: number) => (await tx.select().from(jobs).where(eq(jobs.id, id)))[0];
const checksOf = async (tx: Tx, ids: number[]) => {
  const hashes = (await tx.select({ h: jobs.check_hash }).from(jobs).where(inArray(jobs.id, ids))).map((r) => r.h as string);
  return tx.select().from(sponsorship_checks).where(inArray(sponsorship_checks.text_hash, hashes));
};

const usage = { input_tokens: 2000, output_tokens: 100, cache_read_input_tokens: 1900 };
const say = (decision: string, confidence: number, evidence: string): BatchResult => ({
  type: "succeeded",
  message: { stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ evidence, decision, confidence }) }], usage },
});

// Answers every request with `answer`; each batch has ended by the time it is next asked about.
function fakeClient(answer: (stage: Stage, text: string) => BatchResult) {
  const batches = new Map<string, BatchRequest[]>();
  const cancelled: string[] = [];
  const stageOf = (model: string): Stage => (model === MODELS.haiku ? "haiku" : "sonnet");
  const textOf = (r: BatchRequest) => String(r.params.messages[0].content).replace(/^<ad>\n|\n<\/ad>$/g, "");
  const client: BatchClient = {
    create: async (requests) => {
      const id = `batch-${batches.size + 1}`;
      batches.set(id, requests);
      return id;
    },
    ended: async () => true,
    results: async function* (id) {
      for (const r of batches.get(id)!) yield { custom_id: r.custom_id, result: answer(stageOf(r.params.model), textOf(r)) };
    },
    cancel: async (id) => {
      cancelled.push(id);
    },
  };
  return { client, batches, cancelled };
}

describe("runCheck (design 2026-12-08 §6, §9)", () => {
  it("checks an ad the rules can't settle: Haiku, then Sonnet, then Sponsorship offered", async () => {
    await inRollback(async (tx) => {
      const quote = "Candidates who may require visa sponsorship should discuss this with the hiring manager.";
      expect(readSponsorship(quote).result).toBe("none");
      const [id] = await seed(tx, [quote]);
      const { client } = fakeClient((stage) => say("offered", stage === "haiku" ? 90 : 95, quote));
      const stats = emptyStats();

      await runCheck(tx, client, now, stats, fast);

      expect(await job(tx, id)).toMatchObject({ label: "sponsorship_offered", label_reason: "ai_offered", label_evidence: quote });
      expect(stats).toMatchObject({ sent: { haiku: 1, sonnet: 1 }, answers: { offered: 1, not_offered: 0, unclear: 0, failed: 0 }, relabelled: 1, still_waiting: 0 });
      expect(stats.cost).toBeGreaterThan(0);
      const [c] = await checksOf(tx, [id]);
      expect(c).toMatchObject({ result: "offered", evidence: quote, waiting_for: null, batch_id: null, finished_at: now });
      expect((c.readings as { stage: string }[]).map((r) => r.stage)).toEqual(["haiku", "sonnet"]);
    });
  });

  // The DRW and Hudson River Trading case: the rules saw an offer in the job's own duties.
  it("sends an ad the rules call an offer straight to Sonnet, whose 'not offered' keeps it Open to all", async () => {
    await inRollback(async (tx) => {
      const [id] = await seed(tx, ["We do sponsor visas!"]);
      const { client } = fakeClient(() => say("not_offered", 95, "We do sponsor visas!"));
      const stats = emptyStats();
      await runCheck(tx, client, now, stats, fast);
      expect(stats.sent).toEqual({ haiku: 0, sonnet: 1 });
      expect(await job(tx, id)).toMatchObject({ label: "open_to_all", label_reason: "ai_not_offered", label_evidence: "We do sponsor visas!" });
    });
  });

  it("settles Haiku's confident 'not offered' without asking Sonnet", async () => {
    await inRollback(async (tx) => {
      const [id] = await seed(tx, ["Experience with UK immigration casework."]);
      const { client } = fakeClient(() => say("not_offered", 95, "Experience with UK immigration casework."));
      const stats = emptyStats();
      await runCheck(tx, client, now, stats, fast);
      expect(stats.sent).toEqual({ haiku: 1, sonnet: 0 });
      expect(await job(tx, id)).toMatchObject({ label: "open_to_all", label_reason: "ai_not_offered" });
    });
  });

  it("stops waiting at its time limit, leaving the rest for the next run", async () => {
    await inRollback(async (tx) => {
      const [id] = await seed(tx, ["We do sponsor visas!"]);
      const { client } = fakeClient(() => say("offered", 95, "We do sponsor visas!"));
      const first = emptyStats();
      await runCheck(tx, client, now, first, { ...fast, waitMs: 0 });
      expect(first).toMatchObject({ sent: { haiku: 0, sonnet: 1 }, still_waiting: 1, relabelled: 0 });
      expect(await job(tx, id)).toMatchObject({ label: "open_to_all", label_reason: "awaiting_check" });

      const next = emptyStats();
      await runCheck(tx, client, now, next, fast);
      expect(next).toMatchObject({ sent: { haiku: 0, sonnet: 0 }, answers: { offered: 1 }, still_waiting: 0 });
      expect(await job(tx, id)).toMatchObject({ label: "sponsorship_offered" });
    });
  });

  it("sends an expired request again without using up an attempt, and records it", async () => {
    await inRollback(async (tx) => {
      const [id] = await seed(tx, ["Experience with UK immigration casework."]);
      let calls = 0;
      const { client } = fakeClient(() => (++calls === 1 ? { type: "expired" } : say("not_offered", 95, "Experience with UK immigration casework.")));
      const stats = emptyStats();
      await runCheck(tx, client, now, stats, fast);
      expect(stats.sent).toEqual({ haiku: 2, sonnet: 0 });
      const [c] = await checksOf(tx, [id]);
      expect(c).toMatchObject({ result: "not_offered", attempts: 0, last_error: "expired" });
      expect((c.readings as { error?: string }[]).map((r) => r.error ?? "ok")).toEqual(["expired", "ok"]);
    });
  });

  it("gives up after Sonnet fails 3 times, leaving the job Open to all", async () => {
    await inRollback(async (tx) => {
      const [id] = await seed(tx, ["We do sponsor visas!"]);
      const refused: BatchResult = { type: "succeeded", message: { stop_reason: "refusal", content: [], usage } };
      const { client } = fakeClient(() => refused);
      const stats = emptyStats();
      // A short wait limit, so a fault in counting attempts fails the test rather than hanging it.
      await runCheck(tx, client, now, stats, { ...fast, waitMs: 5_000 });
      expect(stats).toMatchObject({ sent: { haiku: 0, sonnet: 3 }, answers: { failed: 1 }, still_waiting: 0 });
      expect(await job(tx, id)).toMatchObject({ label: "open_to_all", label_reason: "ai_failed" });
    });
  });

  it("sends nothing new once this month's checks have cost the budget, and says so", async () => {
    await inRollback(async (tx) => {
      const [id] = await seed(tx, ["We do sponsor visas!"]);
      await tx.insert(runs).values({ kind: "checks", started_at: new Date("2026-12-02T09:15:00Z"), stats: { cost: 15 } });
      const { client } = fakeClient(() => say("offered", 95, "We do sponsor visas!"));
      const stats = emptyStats();
      await runCheck(tx, client, now, stats, fast);
      expect(stats).toMatchObject({ sent: { haiku: 0, sonnet: 0 }, budget_hit: true, month_cost: 15, still_waiting: 0 });
      expect(await job(tx, id)).toMatchObject({ label_reason: "awaiting_check" });
    });
  });

  it("counts this run's cost towards the month", async () => {
    await inRollback(async (tx) => {
      await seed(tx, ["We do sponsor visas!"]);
      await tx.insert(runs).values({ kind: "checks", started_at: new Date("2026-12-02T09:15:00Z"), stats: { cost: 2 } });
      const { client } = fakeClient(() => say("offered", 95, "We do sponsor visas!"));
      const stats = emptyStats();
      await runCheck(tx, client, now, stats, fast);
      expect(stats.budget_hit).toBe(false);
      expect(stats.month_cost).toBeCloseTo(2 + stats.cost);
    });
  });

  it("sends no more requests than the cap, counting follow-ups, and says so", async () => {
    await inRollback(async (tx) => {
      await seed(tx, ["We do sponsor visas!", "Visa sponsorship is available for this role."]);
      const { client } = fakeClient((stage, text) => say("offered", 95, text.split("\n\n")[1]));
      const stats = emptyStats();
      await runCheck(tx, client, now, stats, { ...fast, cap: 1 });
      expect(stats).toMatchObject({ sent: { haiku: 0, sonnet: 1 }, cap_hit: true, answers: { offered: 1 }, still_waiting: 0 });
    });
  });

  it("doesn't call the cap hit when nothing was left to send", async () => {
    await inRollback(async (tx) => {
      await seed(tx, ["We do sponsor visas!"]);
      const { client } = fakeClient(() => say("offered", 95, "We do sponsor visas!"));
      const stats = emptyStats();
      await runCheck(tx, client, now, stats, { ...fast, cap: 1 });
      expect(stats).toMatchObject({ sent: { haiku: 0, sonnet: 1 }, cap_hit: false });
    });
  });

  it("cancels a batch whose ID can't be saved, so it can't be paid for twice", async () => {
    await inRollback(async (tx) => {
      await seed(tx, ["We do sponsor visas!"]);
      const fake = fakeClient(() => say("offered", 95, "We do sponsor visas!"));
      // Postgres rejects a NUL character in text, so saving this ID fails.
      const client = { ...fake.client, create: async (r: BatchRequest[]) => (await fake.client.create(r), "bad\u0000id") };
      await expect(runCheck(tx, client, now, emptyStats(), fast)).rejects.toThrow();
      expect(fake.cancelled).toEqual(["bad\u0000id"]);
    });
  });

  it("ends a check whose ad was deleted while it was being read", async () => {
    await inRollback(async (tx) => {
      const [id] = await seed(tx, ["We do sponsor visas!"]);
      const { client } = fakeClient(() => say("offered", 95, "We do sponsor visas!"));
      await runCheck(tx, client, now, emptyStats(), { ...fast, waitMs: 0 });
      const [c] = await checksOf(tx, [id]);
      await tx.delete(jobs).where(eq(jobs.id, id));

      const stats = emptyStats();
      await runCheck(tx, client, now, stats, fast);
      const [after] = await tx.select().from(sponsorship_checks).where(eq(sponsorship_checks.id, c.id));
      expect(after).toMatchObject({ result: "failed", last_error: "ad no longer stored", waiting_for: null, batch_id: null });
      expect(stats).toMatchObject({ answers: { failed: 1 }, still_waiting: 0 });
    });
  });

  it("ends a waiting check whose ad was deleted before it was sent", async () => {
    await inRollback(async (tx) => {
      await tx.insert(sponsorship_checks).values({ text_hash: "h-gone", check_version: CHECK_VERSION, waiting_for: "sonnet" });
      const { client } = fakeClient(() => say("offered", 95, "x"));
      const stats = emptyStats();
      await runCheck(tx, client, now, stats, { ...fast, cap: 1 });
      const [c] = await tx.select().from(sponsorship_checks).where(eq(sponsorship_checks.text_hash, "h-gone"));
      expect(c).toMatchObject({ result: "failed", last_error: "ad no longer stored", waiting_for: null });
      expect(stats).toMatchObject({ sent: { haiku: 0, sonnet: 0 }, answers: { failed: 1 }, still_waiting: 0, cap_hit: false });
    });
  });

  it("relabels every live job that shares the checked text", async () => {
    await inRollback(async (tx) => {
      const ids = await seed(tx, ["We do sponsor visas!", "We do sponsor visas!"]);
      const { client } = fakeClient(() => say("offered", 95, "We do sponsor visas!"));
      const stats = emptyStats();
      await runCheck(tx, client, now, stats, fast);
      expect(stats.sent).toEqual({ haiku: 0, sonnet: 1 });
      for (const id of ids) expect((await job(tx, id)).label).toBe("sponsorship_offered");
      expect(stats.relabelled).toBe(2);
    });
  });

  // A collection run labelling at the same moment as a check can write "waiting" over a fresh answer.
  it("relabels a job left waiting though its text already has an answer", async () => {
    await inRollback(async (tx) => {
      const [id] = await seed(tx, ["We do sponsor visas!"]);
      expect(await job(tx, id)).toMatchObject({ label_reason: "awaiting_check" });
      await tx.insert(sponsorship_checks).values({ text_hash: (await job(tx, id)).check_hash!, check_version: CHECK_VERSION, result: "not_offered" });
      const { client, batches } = fakeClient(() => say("offered", 95, "x"));
      const stats = emptyStats();
      await runCheck(tx, client, now, stats, fast);
      expect(batches.size).toBe(0);
      expect(await job(tx, id)).toMatchObject({ label: "open_to_all", label_reason: "ai_not_offered" });
      expect(stats.relabelled).toBe(1);
    });
  });
});
