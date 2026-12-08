// Database side of the AI sponsorship check (design 2026-12-08 §8–9): which texts need a check,
// which checks wait to be sent, which batches are in flight, and this month's spend.
import { and, asc, count, eq, gte, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { job_sources, jobs, runs, sponsors, sponsorship_checks } from "@/db/schema";
import type { Db } from "@/lib/jobs/queries";
import { adText, CHECK_VERSION, type CheckResult, type Decision, type Stage, type StoredAnswer } from "./ai-check";

// One reading as stored in sponsorship_checks.readings.
export type StoredReading = { stage: Stage; decision?: Decision; confidence?: number; evidence?: string; quote_ok?: boolean; error?: string; cost: number };
export type CheckRow = { id: number; text_hash: string; waiting_for: Stage; attempts: number; readings: StoredReading[] };

const checkRow = {
  id: sponsorship_checks.id,
  text_hash: sponsorship_checks.text_hash,
  waiting_for: sponsorship_checks.waiting_for,
  attempts: sponsorship_checks.attempts,
  readings: sponsorship_checks.readings,
};
const asCheckRow = (r: { id: number; text_hash: string; waiting_for: string | null; attempts: number; readings: unknown }) => r as CheckRow;

// Live jobs whose text has no check of this version yet, one job per text.
export async function textsWithoutCheck(conn: Db, limit: number) {
  if (limit <= 0) return [];
  const rows = await conn
    .selectDistinctOn([jobs.check_hash], { hash: jobs.check_hash, title: jobs.title, description_text: jobs.description_text, system: job_sources.system, rating: sponsors.rating })
    .from(jobs)
    .innerJoin(sponsors, eq(sponsors.id, jobs.sponsor_id))
    .innerJoin(job_sources, eq(job_sources.id, jobs.source_id))
    .leftJoin(sponsorship_checks, and(eq(sponsorship_checks.text_hash, jobs.check_hash), eq(sponsorship_checks.check_version, CHECK_VERSION)))
    .where(and(isNull(jobs.closed_at), isNotNull(jobs.check_hash), isNull(sponsorship_checks.id)))
    .orderBy(jobs.check_hash, jobs.id)
    .limit(limit);
  return rows as { hash: string; title: string; description_text: string; system: string; rating: string | null }[];
}

// New checks, waiting for their first model. A text already checked in this version is left alone.
export async function addChecks(conn: Db, rows: { hash: string; first: Stage }[]): Promise<void> {
  if (!rows.length) return;
  await conn
    .insert(sponsorship_checks)
    .values(rows.map((r) => ({ text_hash: r.hash, check_version: CHECK_VERSION, waiting_for: r.first })))
    .onConflictDoNothing();
}

// Checks of this version waiting to be sent (new, moved on to Sonnet, or to be sent again).
export async function checksToSend(conn: Db, limit: number): Promise<CheckRow[]> {
  if (limit <= 0) return [];
  const rows = await conn
    .select(checkRow)
    .from(sponsorship_checks)
    .where(and(eq(sponsorship_checks.check_version, CHECK_VERSION), isNotNull(sponsorship_checks.waiting_for), isNull(sponsorship_checks.batch_id)))
    .orderBy(asc(sponsorship_checks.id))
    .limit(limit);
  return rows.map(asCheckRow);
}

// Checks of this version still waiting for an answer, sent or not.
export async function waitingCount(conn: Db): Promise<number> {
  const [r] = await conn
    .select({ n: count() })
    .from(sponsorship_checks)
    .where(and(eq(sponsorship_checks.check_version, CHECK_VERSION), isNotNull(sponsorship_checks.waiting_for)));
  return r.n;
}

export async function markSent(conn: Db, ids: number[], batchId: string): Promise<void> {
  await conn.update(sponsorship_checks).set({ batch_id: batchId }).where(inArray(sponsorship_checks.id, ids));
}

export async function batchesInFlight(conn: Db): Promise<string[]> {
  const rows = await conn
    .selectDistinct({ id: sponsorship_checks.batch_id })
    .from(sponsorship_checks)
    .where(and(isNotNull(sponsorship_checks.batch_id), isNotNull(sponsorship_checks.waiting_for)));
  return rows.map((r) => r.id as string);
}

export async function checksInBatch(conn: Db, batchId: string): Promise<Map<number, CheckRow>> {
  const rows = await conn
    .select(checkRow)
    .from(sponsorship_checks)
    .where(and(eq(sponsorship_checks.batch_id, batchId), isNotNull(sponsorship_checks.waiting_for)));
  return new Map(rows.map((r) => [r.id, asCheckRow(r)]));
}

export async function saveCheck(conn: Db, id: number, patch: Partial<typeof sponsorship_checks.$inferInsert>): Promise<void> {
  await conn.update(sponsorship_checks).set(patch).where(eq(sponsorship_checks.id, id));
}

// Checks still waiting on a batch whose results are all read came back without a result: send them again.
export async function releaseBatch(conn: Db, batchId: string): Promise<void> {
  await conn
    .update(sponsorship_checks)
    .set({ batch_id: null })
    .where(and(eq(sponsorship_checks.batch_id, batchId), isNotNull(sponsorship_checks.waiting_for)));
}

// The text sent for each fingerprint, from any job that has it (closed jobs stay 7 days).
export async function adTexts(conn: Db, hashes: string[]): Promise<Map<string, string>> {
  if (!hashes.length) return new Map();
  const rows = await conn
    .selectDistinctOn([jobs.check_hash], { hash: jobs.check_hash, title: jobs.title, description_text: jobs.description_text })
    .from(jobs)
    .where(inArray(jobs.check_hash, hashes))
    .orderBy(jobs.check_hash, jobs.id);
  return new Map(rows.map((r) => [r.hash as string, adText(r.title, r.description_text)]));
}

export async function liveJobIds(conn: Db, hashes: string[]): Promise<number[]> {
  if (!hashes.length) return [];
  const rows = await conn
    .select({ id: jobs.id })
    .from(jobs)
    .where(and(isNull(jobs.closed_at), inArray(jobs.check_hash, hashes)));
  return rows.map((r) => r.id);
}

// Live jobs still shown as waiting though their text has an answer of this version. A collection run
// labelling at the same moment as a check can write "waiting" over a fresh answer; nothing else would
// relabel those jobs.
export async function waitingWithAnswer(conn: Db): Promise<number[]> {
  const rows = await conn
    .select({ id: jobs.id })
    .from(jobs)
    .innerJoin(sponsorship_checks, and(eq(sponsorship_checks.text_hash, jobs.check_hash), eq(sponsorship_checks.check_version, CHECK_VERSION)))
    .where(and(isNull(jobs.closed_at), eq(jobs.label_reason, "awaiting_check"), isNotNull(sponsorship_checks.result)));
  return rows.map((r) => r.id);
}

// The final answers stored for these texts, current check version only (design 2026-12-08 §8).
export async function storedAnswers(conn: Db, hashes: string[]): Promise<Map<string, StoredAnswer>> {
  if (!hashes.length) return new Map();
  const rows = await conn
    .select({ hash: sponsorship_checks.text_hash, result: sponsorship_checks.result, evidence: sponsorship_checks.evidence })
    .from(sponsorship_checks)
    .where(and(eq(sponsorship_checks.check_version, CHECK_VERSION), inArray(sponsorship_checks.text_hash, hashes), isNotNull(sponsorship_checks.result)));
  return new Map(rows.map((r) => [r.hash, { result: r.result as CheckResult, evidence: r.evidence }]));
}

// What this month's check runs cost, from the estimates in their stats (design §10).
export async function monthCost(conn: Db, now: Date): Promise<number> {
  const [r] = await conn
    .select({ total: sql<string>`coalesce(sum((${runs.stats}->>'cost')::numeric), 0)` })
    .from(runs)
    .where(and(eq(runs.kind, "checks"), gte(runs.started_at, sql`date_trunc('month', ${now.toISOString()}::timestamptz, 'UTC')`)));
  return Number(r.total);
}
