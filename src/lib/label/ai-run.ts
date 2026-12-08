// One run of the AI sponsorship check (design: docs/superpowers/specs/2026-12-08-ai-sponsorship-check-design.md §9):
// read finished batches, send new and follow-up readings, and relabel the jobs whose answer is
// final. Labels are first brought up to the current labeller version by the caller (scripts/check.ts).
import { checkForJob, costOf, nextStep, readResult, type BatchResult, type CheckResult } from "./ai-check";
import type { BatchClient } from "./ai-client";
import { requestFor } from "./ai-prompt";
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
  type CheckRow,
  type StoredReading,
} from "./ai-store";
import { labelJobs } from "./store";
import type { Db } from "@/lib/jobs/queries";

export const RUN_CAP = 1500; // requests per run (design §9)
// $ a month. A ceiling against faults, not the expected spend ($3–5): once this month's check runs
// have cost this much, nothing new is sent (design §10).
export const BUDGET = 15;

export type CheckStats = {
  sent: { haiku: number; sonnet: number };
  answers: Record<CheckResult, number>;
  relabelled: number;
  by_label: Record<string, number>;
  still_waiting: number;
  cost: number; // this run, $
  month_cost: number; // this month, this run included, $
  budget_hit: boolean;
  cap_hit: boolean; // more was waiting than the cap allowed
};

export const emptyStats = (): CheckStats => ({
  sent: { haiku: 0, sonnet: 0 },
  answers: { offered: 0, not_offered: 0, unclear: 0, failed: 0 },
  relabelled: 0,
  by_label: {},
  still_waiting: 0,
  cost: 0,
  month_cost: 0,
  budget_hit: false,
  cap_hit: false,
});

type Opts = { cap?: number; budget?: number; waitMs?: number; pollMs?: number; sleep?: (ms: number) => Promise<void>; clock?: () => number };

// Fills `stats` as it goes, so a failure part-way still records what happened.
export async function runCheck(conn: Db, client: BatchClient, now: Date, stats: CheckStats, opts: Opts = {}): Promise<void> {
  // Waits up to 30 minutes for batches (they took 5–10 minutes in the trials); the rest is picked up next run.
  const { cap = RUN_CAP, budget = BUDGET, waitMs = 30 * 60_000, pollMs = 60_000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), clock = Date.now } = opts;
  const deadline = clock() + waitMs;
  const monthBefore = await monthCost(conn, now);
  const finished = new Set<string>();
  for (;;) {
    await collect(conn, client, now, stats, finished);
    const room = cap - stats.sent.haiku - stats.sent.sonnet;
    // Over budget: only read what was already sent for.
    if (monthBefore + stats.cost >= budget) stats.budget_hit = true;
    else if (room > 0) await send(conn, client, now, stats, room);
    else stats.cap_hit ||= (await textsWithoutCheck(conn, 1)).length + (await checksToSend(conn, 1)).length > 0;
    if (!(await batchesInFlight(conn)).length || clock() >= deadline) break;
    await sleep(pollMs);
  }

  const ids = [...new Set([...(await liveJobIds(conn, [...finished])), ...(await waitingWithAnswer(conn))])];
  if (ids.length) {
    const r = await labelJobs(conn, now, { jobIds: ids, all: true });
    stats.relabelled = r.labelled;
    stats.by_label = r.by_label;
  }
  stats.still_waiting = await waitingCount(conn);
  stats.cost = Math.round(stats.cost * 1e4) / 1e4;
  stats.month_cost = Math.round((monthBefore + stats.cost) * 1e4) / 1e4;
}

// Reads every finished batch and stores what follows each reading.
async function collect(conn: Db, client: BatchClient, now: Date, stats: CheckStats, finished: Set<string>) {
  for (const batchId of await batchesInFlight(conn)) {
    if (!(await client.ended(batchId))) continue;
    const rows = await checksInBatch(conn, batchId);
    const texts = await adTexts(conn, [...new Set([...rows.values()].map((r) => r.text_hash))]);
    for await (const { custom_id, result } of client.results(batchId)) {
      const row = rows.get(Number(custom_id.replace(/^check-/, "")));
      if (row) await apply(conn, row, result, texts.get(row.text_hash), now, stats, finished);
    }
    await releaseBatch(conn, batchId);
  }
}

// Every job with the check's text was deleted: nothing is left to read or label.
async function endWithoutAd(conn: Db, row: CheckRow, now: Date, stats: CheckStats) {
  await saveCheck(conn, row.id, { waiting_for: null, batch_id: null, result: "failed", last_error: "ad no longer stored", finished_at: now });
  stats.answers.failed++;
}

async function apply(conn: Db, row: CheckRow, result: BatchResult, text: string | undefined, now: Date, stats: CheckStats, finished: Set<string>) {
  if (text === undefined) return endWithoutAd(conn, row, now, stats);
  const r = readResult(row.waiting_for, text, result);
  const cost = costOf(r.stage, r.usage);
  stats.cost += cost;
  const reading: StoredReading = "error" in r ? { stage: r.stage, error: r.error, cost } : { stage: r.stage, decision: r.decision, confidence: r.confidence, evidence: r.evidence, quote_ok: r.quote_ok, cost };
  const readings = [...row.readings, reading];
  const next = nextStep(r, row.attempts);
  if ("final" in next) {
    await saveCheck(conn, row.id, { waiting_for: null, batch_id: null, result: next.final, evidence: next.evidence, readings, finished_at: now });
    stats.answers[next.final]++;
    finished.add(row.text_hash);
  } else if ("ask" in next) {
    await saveCheck(conn, row.id, { waiting_for: "sonnet", batch_id: null, attempts: 0, readings });
  } else {
    // Send the same reading again; an expired or cancelled request doesn't use up an attempt.
    await saveCheck(conn, row.id, { batch_id: null, attempts: row.attempts + (next.counts ? 1 : 0), last_error: "error" in r ? r.error : null, readings });
  }
}

// Sends new texts and checks waiting for a reading, in one batch.
async function send(conn: Db, client: BatchClient, now: Date, stats: CheckStats, room: number) {
  const fresh = await textsWithoutCheck(conn, room);
  await addChecks(
    conn,
    fresh.flatMap((t) => {
      const c = checkForJob(t, t);
      return c && c.hash === t.hash ? [{ hash: t.hash, first: c.first }] : [];
    }),
  );
  const due = await checksToSend(conn, room);
  const texts = await adTexts(conn, due.map((c) => c.text_hash));
  for (const c of due) if (!texts.has(c.text_hash)) await endWithoutAd(conn, c, now, stats);
  const sending = due.filter((c) => texts.has(c.text_hash));
  if (!sending.length) return;
  const batchId = await client.create(sending.map((c) => ({ custom_id: `check-${c.id}`, params: requestFor(c.waiting_for, texts.get(c.text_hash)!) })));
  for (const c of sending) stats.sent[c.waiting_for]++;
  // A batch whose ID isn't saved would be sent again next run and paid for twice: cancel it.
  try {
    await markSent(conn, sending.map((c) => c.id), batchId);
  } catch (e) {
    await client.cancel(batchId);
    throw e;
  }
}
