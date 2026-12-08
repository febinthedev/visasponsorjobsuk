// The AI sponsorship check (design: docs/superpowers/specs/2026-12-08-ai-sponsorship-check-design.md).
// Pure parts: which ads are checked, the text sent, the quote check, reading a result, what follows, and cost.
import { createHash } from "node:crypto";
import { readSponsorship, type Sponsorship } from "./sponsorship";

// Stored with every check. Change it when the instructions, examples, models, thresholds or
// final-answer rules change: every ad is then checked again (about $1.60).
export const CHECK_VERSION = "2026-12-08";
export const MODELS = { haiku: "claude-haiku-5-5", sonnet: "claude-sonnet-5-5" } as const;
export type Stage = keyof typeof MODELS;

const VISA_WORDS = /\b(?:sponsor|visa|work permit|right to work|immigration|skilled worker)/i;
const OWN_VISA_FIELD = new Set(["nhs_jobs", "teaching_vacancies"]);

export type Check = { text: string; hash: string; first: Stage };

export const adText = (title: string, description: string) => (title ? `Job title: ${title}\n\n${description}` : description);
export const fingerprint = (text: string) => createHash("sha256").update(text).digest("hex");

// Null when the rules settle the label alone (design §5, steps 1–4).
export function checkFor(job: { title: string; description_text: string; system?: string }, sponsor: { rating: string | null }, rules: Sponsorship): Check | null {
  if (job.system && OWN_VISA_FIELD.has(job.system)) return null;
  if (rules.result === "denied" || sponsor.rating !== "a") return null;
  if (!VISA_WORDS.test(`${job.title}\n${job.description_text}`)) return null;
  const text = adText(job.title, job.description_text);
  return { text, hash: fingerprint(text), first: rules.result === "offered" ? "sonnet" : "haiku" };
}

// The same, reading the rules itself (for code that only has the job). NHS Jobs and Teaching
// Vacancies never get a check, so their own rules don't matter here.
export const checkForJob = (job: { title: string; description_text: string; system?: string }, sponsor: { rating: string | null }) =>
  checkFor(job, sponsor, readSponsorship(job.description_text));

// A quote passes when it is empty, or appears in the text sent and starts and ends at an edge (a
// line, a bullet or a sentence), so a fragment cut from a refusal ("offer visa sponsorship" from "We
// don't offer visa sponsorship") fails. Compared after straightening curly quotes, collapsing spaces
// and blank lines, and ignoring case. On 289 real quotes (2026-12-08), 287 passed; both failures
// were refusal clauses.
const norm = (s: string) =>
  s.replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[^\S\n]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{2,}/g, "\n").toLowerCase();
const BULLET = /^[-•*·] ?/;
const AT_START = /(?:^|\n|[.!?:] |(?:^|\n)[-•*·] ?)$/; // tested against the 3 characters before the quote
const ENDS_SENTENCE = /[.!?:)]$/;

export function quoteOk(text: string, quote: string): boolean {
  if (quote === "") return true;
  const body = norm(text);
  const q = norm(quote).trim().replace(BULLET, "");
  if (!q) return false;
  for (let at = body.indexOf(q); at >= 0; at = body.indexOf(q, at + 1)) {
    const next = body[at + q.length];
    if (AT_START.test(body.slice(Math.max(0, at - 3), at)) && (next === undefined || next === "\n" || ENDS_SENTENCE.test(q))) return true;
  }
  return false;
}

export type Decision = "offered" | "not_offered" | "unclear";
export type Usage = { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null };
// The parts of the SDK's batch result this code reads.
export type BatchResult =
  | { type: "succeeded"; message: { stop_reason: string | null; content: { type: string; text?: string }[]; usage: Usage } }
  | { type: "errored"; error: { error?: { type?: string; message?: string } } }
  | { type: "canceled" }
  | { type: "expired" };
export type Reading = { stage: Stage; decision: Decision; confidence: number; evidence: string; quote_ok: boolean; usage: Usage };
// counts: whether it uses up one of a reading's attempts (an expired or cancelled request doesn't).
export type Failure = { stage: Stage; error: string; counts: boolean; usage?: Usage };

const DECISIONS = new Set(["offered", "not_offered", "unclear"]);

export function readResult(stage: Stage, text: string, r: BatchResult): Reading | Failure {
  if (r.type === "expired" || r.type === "canceled") return { stage, error: r.type, counts: false };
  if (r.type === "errored") return { stage, error: [r.error.error?.type, r.error.error?.message].filter(Boolean).join(": ") || "error", counts: true };
  const { stop_reason, content, usage } = r.message;
  const fail = (error: string): Failure => ({ stage, error, counts: true, usage });
  if (stop_reason === "max_tokens") return fail("cut off (max_tokens)");
  if (stop_reason === "refusal") return fail("refused");
  let j: { evidence?: unknown; decision?: unknown; confidence?: unknown } | null;
  try {
    j = JSON.parse(content.find((c) => c.type === "text")?.text ?? "");
  } catch {
    return fail("unreadable reply");
  }
  if (typeof j?.evidence !== "string" || typeof j.decision !== "string" || !DECISIONS.has(j.decision) || typeof j.confidence !== "number") return fail("unreadable reply");
  return { stage, decision: j.decision as Decision, confidence: j.confidence, evidence: j.evidence, quote_ok: quoteOk(text, j.evidence), usage };
}

export const LOW_CONFIDENCE = 80; // Haiku below this: Sonnet re-reads
export const OFFER_FLOOR = 70; // Sonnet's offered needs at least this (design §6)
export const MAX_ATTEMPTS = 3; // failed Sonnet readings before giving up
export type CheckResult = Decision | "failed";
export type StoredAnswer = { result: CheckResult; evidence: string | null };
export type Next = { final: CheckResult; evidence: string | null } | { ask: "sonnet" } | { retry: true; counts: boolean };

// What follows a reading (design §6). attempts: failed attempts at this reading so far, not
// counting this one. Only a quote that passed the check is ever kept.
export function nextStep(r: Reading | Failure, attempts: number): Next {
  if ("error" in r) {
    if (!r.counts) return { retry: true, counts: false };
    if (r.stage === "haiku") return { ask: "sonnet" };
    return attempts + 1 >= MAX_ATTEMPTS ? { final: "failed", evidence: null } : { retry: true, counts: true };
  }
  const quote = r.quote_ok && r.evidence ? r.evidence : null;
  if (r.stage === "haiku") return r.decision !== "not_offered" || r.confidence < LOW_CONFIDENCE || !r.quote_ok ? { ask: "sonnet" } : { final: "not_offered", evidence: quote };
  if (r.decision === "offered") return quote && r.confidence >= OFFER_FLOOR ? { final: "offered", evidence: quote } : { final: "unclear", evidence: quote };
  return { final: r.decision, evidence: quote };
}

// Batch prices, $ per million tokens: half the standard rate (checked 2026-12-07). Input, output,
// 1-hour cache write (2x input), cache read (Haiku 0.1x, Sonnet 0.05x input).
const PRICES: Record<Stage, [number, number, number, number]> = { haiku: [0.05, 0.25, 0.1, 0.005], sonnet: [1, 5, 2, 0.05] };

export function costOf(stage: Stage, u: Usage | undefined): number {
  if (!u) return 0;
  const [input, output, cacheWrite, cacheRead] = PRICES[stage];
  return (u.input_tokens * input + u.output_tokens * output + (u.cache_creation_input_tokens ?? 0) * cacheWrite + (u.cache_read_input_tokens ?? 0) * cacheRead) / 1e6;
}
