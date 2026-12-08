# AI sponsorship check: build plan

Date: 2026-12-08
Design (approved by the founder 2026-12-08): `docs/superpowers/specs/2026-12-08-ai-sponsorship-check-design.md`. Read it first; this plan doesn't repeat its reasons.

**Goal.** A job is labelled Sponsorship offered only when Claude Sonnet 5.5 confirms it, with a checked quote. Answers come through the Message Batches API and are stored per ad text. Rule refusals, ads with no visa words, non-A-rated employers, NHS Jobs and Teaching Vacancies never go to the AI.

**Shape of the build**
- `src/lib/label/ai-check.ts` holds the pure parts:
  - which ads are checked, and the text sent;
  - the quote check;
  - reading a batch result;
  - what happens after a reading;
  - cost.
- `src/lib/label/ai-prompt.ts` holds the instructions, the schema and the request.
- `src/lib/label/ai-client.ts` is a thin adapter over `@anthropic-ai/sdk` batches. Tests use a fake.
- `src/lib/label/ai-store.ts` holds the database side of checks.
- `src/lib/label/ai-run.ts` is the run itself (`runCheck`). It uses the store and a client, and never touches Telegram.
- `src/lib/telegram/withdraw.ts` deletes or edits channel posts of jobs that lost Sponsorship offered.
- `scripts/check.ts` runs a check and records it. `scripts/check-eval.ts` is the by-hand check of the instructions.
- `.github/workflows/sponsorship-check.yml` runs the check hourly.

**Rules for every task**
- **Test first.** Write the test, run it, and see it fail for the expected reason. Then write the least code that passes, and run the test again. Never skip the red run.
- **Run the whole suite at the end of each task:** `npm test`. It takes about 80 s. Name any failure in the task notes, even one this task didn't cause.
- **Database tests** (`*.db.test.ts`) run inside a transaction that is rolled back. Copy the `inRollback` helper from `src/lib/label/store.db.test.ts`.
- **Never print `ANTHROPIC_API_KEY`, the Telegram token or the channel ID.**
- **Don't push until Task 21.** A partial push would turn every rule offer into Open to all, with nothing running to confirm them. The founder commits and pushes once, at the end.
- **The founder runs migrations.** After Task 9, stop and ask them to run `npm run db:migrate` before any database task.

---

## Task 1. Which ads are checked, and the text sent

**Files:** create `src/lib/label/ai-check.ts` and `src/lib/label/ai-check.test.ts`.

**Step 1: failing tests** (`ai-check.test.ts`)
```ts
import { describe, expect, it } from "vitest";
import { adText, checkFor, fingerprint } from "./ai-check";
import { readSponsorship } from "./sponsorship";

type Ad = { title: string; description_text: string; system?: string };
const A = { rating: "a" };
const ad = (description_text: string, extra: Partial<Ad> = {}): Ad => ({ title: "Software Engineer", description_text, ...extra });
const check = (job: Ad, sponsor = A) => checkFor(job, sponsor, readSponsorship(job.description_text));

describe("checkFor (design §5)", () => {
  it("sends an ad the rules call an offer straight to Sonnet, with the title in the text", () => {
    const text = "Job title: Software Engineer\n\nVisa sponsorship: We do sponsor visas!";
    expect(check(ad("Visa sponsorship: We do sponsor visas!"))).toEqual({ text, hash: fingerprint(text), first: "sonnet" });
  });

  it("sends other ads with visa words to Haiku first", () => {
    expect(check(ad("Experience with UK immigration casework."))?.first).toBe("haiku");
  });

  it("never sends a refusal the rules found (founder 2026-12-08)", () => {
    expect(check(ad("We do not sponsor visas."))).toBeNull();
  });

  it("never sends an ad without visa words; words must start a word, and the title counts", () => {
    expect(check(ad("Join our team. Advisable to bring a laptop."))).toBeNull();
    expect(check({ title: "Immigration Specialist", description_text: "Join our team." })?.first).toBe("haiku");
  });

  it("never sends ads from employers without an A-rated licence", () => {
    expect(check(ad("We do sponsor visas!"), { rating: "b" })).toBeNull();
  });

  it("leaves NHS Jobs and Teaching Vacancies to their own rules", () => {
    expect(check(ad("We do sponsor visas!", { system: "nhs_jobs" }))).toBeNull();
    expect(check(ad("We do sponsor visas!", { system: "teaching_vacancies" }))).toBeNull();
  });
});

describe("adText", () => {
  it("leaves the title line out when there is no title (check:eval sends sentences only)", () => {
    expect(adText("", "We do sponsor visas!")).toBe("We do sponsor visas!");
  });
});
```
Run `npx vitest run src/lib/label/ai-check.test.ts`. Expected: it fails because the module doesn't exist.

**Step 2: code** (`ai-check.ts`)
```ts
// The AI sponsorship check (design: docs/superpowers/specs/2026-12-08-ai-sponsorship-check-design.md).
// Pure parts: which ads are checked, the text sent, the quote check, reading a result, what follows.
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

// The same, reading the rules itself (for code that only has the job).
export const checkForJob = (job: { title: string; description_text: string; system?: string }, sponsor: { rating: string | null }) =>
  checkFor(job, sponsor, readSponsorship(job.description_text));
```
Run the test again. Expected: it passes. Then run `npm test`.

---

## Task 2. The quote check

**Files:** `ai-check.ts` and `ai-check.test.ts`.

**Step 1: failing tests**
```ts
import { quoteOk } from "./ai-check";

describe("quoteOk (design §6)", () => {
  const text = "Job title: Engineer\n\nWe are hiring. Visa sponsorship is available for this role. Apply now.\n\nBenefits:\n- Relocation support, including visa sponsorship and allowance\n- Pension\n\nWe can’t sponsor  every\trole.";
  it("passes an empty quote", () => expect(quoteOk(text, "")).toBe(true));
  it("passes a whole sentence from the middle of a paragraph", () => expect(quoteOk(text, "Visa sponsorship is available for this role.")).toBe(true));
  it("passes a bullet line, with or without its bullet", () => {
    expect(quoteOk(text, "- Relocation support, including visa sponsorship and allowance")).toBe(true);
    expect(quoteOk(text, "Relocation support, including visa sponsorship and allowance")).toBe(true);
  });
  it("ignores curly quotes, extra spaces and case", () => expect(quoteOk(text, "we can't sponsor every role.")).toBe(true));
  it("passes a quote spanning lines", () => expect(quoteOk("Visa Sponsorship:\nWe do sponsor visas!", "Visa Sponsorship:\nWe do sponsor visas!")).toBe(true));
  it("fails a made-up quote", () => expect(quoteOk(text, "The ad never mentions visa or sponsorship for the applicant.")).toBe(false));
  it("fails a fragment cut from a refusal", () => expect(quoteOk("We don't offer visa sponsorship.", "offer visa sponsorship")).toBe(false));
  // The two quotes that failed in the 2026-12-08 check were clauses after a semicolon.
  it("fails a clause that starts after a semicolon", () =>
    expect(quoteOk("We welcome applicants; however, we are unable to provide visa sponsorship for this post.", "however, we are unable to provide visa sponsorship for this post.")).toBe(false));
});
```

**Step 2: code**
```ts
// Quotes are compared after straightening curly quotes, collapsing spaces and blank lines, and
// ignoring case. A quote must start and end at an edge, so a fragment cut from a refusal fails.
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
```
Run the tests, then `npm test`.

---

## Task 3. Instructions, schema and request

**Files:** create `src/lib/label/ai-prompt.ts` and `src/lib/label/ai-prompt.test.ts`.

**Step 1: failing tests**
```ts
import { describe, expect, it } from "vitest";
import { INSTRUCTIONS, requestFor, SCHEMA } from "./ai-prompt";

describe("requestFor", () => {
  it("asks for the agreed answer shape, with the instructions cached for an hour", () => {
    const p = requestFor("haiku", "Job title: X\n\nWe do sponsor visas!");
    expect(p.model).toBe("claude-haiku-5-5");
    expect(p.max_tokens).toBe(4000);
    expect(p.system).toEqual([{ type: "text", text: INSTRUCTIONS, cache_control: { type: "ephemeral", ttl: "1h" } }]);
    expect(p.messages).toEqual([{ role: "user", content: "<ad>\nJob title: X\n\nWe do sponsor visas!\n</ad>" }]);
    expect(p.output_config).toEqual({ effort: "medium", format: { type: "json_schema", schema: SCHEMA } });
    expect(requestFor("sonnet", "x").model).toBe("claude-sonnet-5-5");
  });

  it("carries all 19 examples, including the founder's Apolitical ruling", () => {
    expect(INSTRUCTIONS.match(/^- ".*" -> /gm)).toHaveLength(19);
    expect(INSTRUCTIONS).toContain('- "Visa sponsorship: UK national or visa holder preferred, but not a dealbreaker" -> not_offered (a preference, not a promise to sponsor)');
  });
});
```

**Step 2: code**
- Copy the instructions and the 19 examples from the design's Appendix A, word for word.
- Keep the `EXAMPLES` array as `[sentence, decision, why]` tuples, exactly as in the appendix table.
- The examples block is built as in the 2026-12-08 check:
```ts
${EXAMPLES.map(([s, d, why]) => `- ${JSON.stringify(s)} -> ${d}${why ? ` (${why})` : ""}`).join("\n")}
```

The rest of the module:
```ts
import type Anthropic from "@anthropic-ai/sdk";
import { MODELS, type Stage } from "./ai-check";

export const SCHEMA = {
  type: "object",
  properties: { evidence: { type: "string" }, decision: { type: "string", enum: ["offered", "not_offered", "unclear"] }, confidence: { type: "integer" } },
  required: ["evidence", "decision", "confidence"],
  additionalProperties: false,
};

export function requestFor(stage: Stage, text: string): Anthropic.Messages.MessageCreateParamsNonStreaming {
  return {
    model: MODELS[stage],
    max_tokens: 4000,
    system: [{ type: "text", text: INSTRUCTIONS, cache_control: { type: "ephemeral", ttl: "1h" } }],
    messages: [{ role: "user", content: `<ad>\n${text}\n</ad>` }],
    output_config: { effort: "medium", format: { type: "json_schema", schema: SCHEMA } },
  };
}
```
If TypeScript rejects the `SCHEMA` type in `output_config`, add `as const` or type it with the SDK's schema type. Don't loosen the request. Run the tests, then `npm test`.

---

## Task 4. Reading a batch result

**Files:** `ai-check.ts` and `ai-check.test.ts`.

**Step 1: failing tests**
```ts
import { readResult, type BatchResult } from "./ai-check";

const TEXT = "Job title: X\n\nVisa sponsorship is available.";
const usage = { input_tokens: 1000, output_tokens: 100 };
const reply = (body: string, stop_reason = "end_turn"): BatchResult => ({ type: "succeeded", message: { stop_reason, content: [{ type: "text", text: body }], usage } });
const answer = (o: object) => reply(JSON.stringify(o));

describe("readResult", () => {
  it("reads a good answer and checks its quote", () => {
    expect(readResult("haiku", TEXT, answer({ evidence: "Visa sponsorship is available.", decision: "offered", confidence: 92 }))).toEqual({
      stage: "haiku", decision: "offered", confidence: 92, evidence: "Visa sponsorship is available.", quote_ok: true, usage,
    });
    expect(readResult("haiku", TEXT, answer({ evidence: "We sponsor visas.", decision: "offered", confidence: 92 }))).toMatchObject({ quote_ok: false });
  });

  it("counts a cut-off, a refusal, bad JSON, a wrong decision and an error as failed attempts", () => {
    expect(readResult("sonnet", TEXT, reply("{", "max_tokens"))).toMatchObject({ error: "cut off (max_tokens)", counts: true });
    expect(readResult("sonnet", TEXT, reply("", "refusal"))).toMatchObject({ error: "refused", counts: true });
    expect(readResult("sonnet", TEXT, reply("not json"))).toMatchObject({ error: "unreadable reply", counts: true });
    expect(readResult("sonnet", TEXT, answer({ evidence: "", decision: "maybe", confidence: 5 }))).toMatchObject({ error: "unreadable reply", counts: true });
    expect(readResult("sonnet", TEXT, { type: "errored", error: { error: { type: "overloaded_error", message: "Overloaded" } } })).toMatchObject({ error: "overloaded_error: Overloaded", counts: true });
  });

  it("doesn't count an expired or cancelled request: it is just sent again", () => {
    expect(readResult("haiku", TEXT, { type: "expired" })).toEqual({ stage: "haiku", error: "expired", counts: false });
    expect(readResult("haiku", TEXT, { type: "canceled" })).toEqual({ stage: "haiku", error: "canceled", counts: false });
  });
});
```

**Step 2: code**
```ts
export type Decision = "offered" | "not_offered" | "unclear";
export type Usage = { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number | null; cache_read_input_tokens?: number | null };
// The parts of the SDK's MessageBatchResult this code reads (the SDK's type fits this one).
export type BatchResult =
  | { type: "succeeded"; message: { stop_reason: string | null; content: { type: string; text?: string }[]; usage: Usage } }
  | { type: "errored"; error: { error?: { type?: string; message?: string } } }
  | { type: "canceled" }
  | { type: "expired" };
export type Reading = { stage: Stage; decision: Decision; confidence: number; evidence: string; quote_ok: boolean; usage: Usage };
export type Failure = { stage: Stage; error: string; counts: boolean; usage?: Usage };

const DECISIONS = new Set(["offered", "not_offered", "unclear"]);

export function readResult(stage: Stage, text: string, r: BatchResult): Reading | Failure {
  if (r.type === "expired" || r.type === "canceled") return { stage, error: r.type, counts: false };
  if (r.type === "errored") return { stage, error: [r.error.error?.type, r.error.error?.message].filter(Boolean).join(": ") || "error", counts: true };
  const { stop_reason, content, usage } = r.message;
  const fail = (error: string): Failure => ({ stage, error, counts: true, usage });
  if (stop_reason === "max_tokens") return fail("cut off (max_tokens)");
  if (stop_reason === "refusal") return fail("refused");
  let j: { evidence?: unknown; decision?: unknown; confidence?: unknown };
  try {
    j = JSON.parse(content.find((c) => c.type === "text")?.text ?? "");
  } catch {
    return fail("unreadable reply");
  }
  if (typeof j.evidence !== "string" || typeof j.decision !== "string" || !DECISIONS.has(j.decision) || typeof j.confidence !== "number") return fail("unreadable reply");
  return { stage, decision: j.decision as Decision, confidence: j.confidence, evidence: j.evidence, quote_ok: quoteOk(text, j.evidence), usage };
}
```
Run the tests, then `npm test`.

---

## Task 5. What happens after a reading

**Files:** `ai-check.ts` and `ai-check.test.ts`.

**Step 1: failing tests**
```ts
import { nextStep, type Reading } from "./ai-check";

const read = (stage: "haiku" | "sonnet", o: Partial<Reading>): Reading => ({ stage, decision: "not_offered", confidence: 95, evidence: "", quote_ok: true, usage, ...o });

describe("nextStep (design §6)", () => {
  it("settles Haiku's confident 'not offered' with a good quote", () => {
    expect(nextStep(read("haiku", { evidence: "We do not sponsor visas." }), 0)).toEqual({ final: "not_offered", evidence: "We do not sponsor visas." });
  });

  it("sends Haiku's offered, unclear, unsure (<80), bad-quote and failed answers to Sonnet", () => {
    for (const o of [{ decision: "offered" as const }, { decision: "unclear" as const }, { confidence: 79 }, { quote_ok: false }]) expect(nextStep(read("haiku", o), 0)).toEqual({ ask: "sonnet" });
    expect(nextStep({ stage: "haiku", error: "refused", counts: true }, 0)).toEqual({ ask: "sonnet" });
  });

  it("sends an expired request again, to the same model, without counting it", () => {
    expect(nextStep({ stage: "haiku", error: "expired", counts: false }, 0)).toEqual({ retry: true, counts: false });
    expect(nextStep({ stage: "sonnet", error: "expired", counts: false }, 2)).toEqual({ retry: true, counts: false });
  });

  it("turns green only on Sonnet's offered, at least 70 sure, with a good quote", () => {
    expect(nextStep(read("sonnet", { decision: "offered", confidence: 70, evidence: "Visa sponsorship is available." }), 0)).toEqual({ final: "offered", evidence: "Visa sponsorship is available." });
    expect(nextStep(read("sonnet", { decision: "offered", confidence: 69, evidence: "Visa sponsorship is available." }), 0)).toEqual({ final: "unclear", evidence: "Visa sponsorship is available." });
    expect(nextStep(read("sonnet", { decision: "offered", evidence: "" }), 0)).toEqual({ final: "unclear", evidence: null });
    expect(nextStep(read("sonnet", { decision: "offered", evidence: "made up", quote_ok: false }), 0)).toEqual({ final: "unclear", evidence: null });
  });

  it("keeps Sonnet's not offered and unclear, storing only a quote that passed", () => {
    expect(nextStep(read("sonnet", { decision: "unclear", evidence: "x", quote_ok: false }), 0)).toEqual({ final: "unclear", evidence: null });
    expect(nextStep(read("sonnet", { decision: "not_offered", evidence: "We do not sponsor visas." }), 0)).toEqual({ final: "not_offered", evidence: "We do not sponsor visas." });
  });

  it("tries Sonnet 3 times in all, then gives up as failed", () => {
    const f = { stage: "sonnet" as const, error: "refused", counts: true };
    expect(nextStep(f, 0)).toEqual({ retry: true, counts: true });
    expect(nextStep(f, 1)).toEqual({ retry: true, counts: true });
    expect(nextStep(f, 2)).toEqual({ final: "failed", evidence: null });
  });
});
```

**Step 2: code**
```ts
export const LOW_CONFIDENCE = 80; // Haiku below this: Sonnet re-reads
export const OFFER_FLOOR = 70; // Sonnet's offered needs at least this (design §6)
export const MAX_ATTEMPTS = 3; // failed Sonnet readings before giving up
export type CheckResult = Decision | "failed";
export type StoredAnswer = { result: CheckResult; evidence: string | null };
export type Next = { final: CheckResult; evidence: string | null } | { ask: "sonnet" } | { retry: true; counts: boolean };

// attempts: failed attempts at this reading so far, not counting this one.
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
```
Run the tests, then `npm test`.

---

## Task 6. Cost

**Files:** `ai-check.ts` and `ai-check.test.ts`.

**Step 1: failing test**
```ts
import { costOf } from "./ai-check";

describe("costOf (batch prices, design §10)", () => {
  it("prices each kind of token at half the standard rate", () => {
    expect(costOf("haiku", { input_tokens: 1e6, output_tokens: 1e6, cache_creation_input_tokens: 1e6, cache_read_input_tokens: 1e6 })).toBeCloseTo(0.05 + 0.25 + 0.1 + 0.005);
    expect(costOf("sonnet", { input_tokens: 1e6, output_tokens: 1e6, cache_creation_input_tokens: 1e6, cache_read_input_tokens: 1e6 })).toBeCloseTo(1 + 5 + 2 + 0.05);
    expect(costOf("sonnet", undefined)).toBe(0);
  });
});
```

**Step 2: code**
```ts
// Batch prices, $ per million tokens (half the standard rate; checked 2026-12-07):
// input, output, 1-hour cache write (2x input), cache read (Haiku 0.1x, Sonnet 0.05x input).
const PRICES: Record<Stage, [number, number, number, number]> = { haiku: [0.05, 0.25, 0.1, 0.005], sonnet: [1, 5, 2, 0.05] };

export function costOf(stage: Stage, u: Usage | undefined): number {
  if (!u) return 0;
  const [i, o, w, r] = PRICES[stage];
  return (u.input_tokens * i + u.output_tokens * o + (u.cache_creation_input_tokens ?? 0) * w + (u.cache_read_input_tokens ?? 0) * r) / 1e6;
}
```
Run the test, then `npm test`.

---

## Task 7. Labels that use the stored answer

**Files:**
- `src/lib/label/sponsorship.ts`: widen the `reason` type only.
- `src/lib/label/decide.ts` and `decide.test.ts`.
- `src/lib/label/label-job.ts` and `label-job.test.ts`.

**Step 1: failing tests**

In `decide.test.ts`:
```ts
it("keeps the AI's reason and quote when there is no offer", () => {
  expect(decideLabel(base({ sponsorship: { result: "none", evidence: "- Own visa sponsorship", reason: "ai_not_offered" } }))).toEqual({ label: "open_to_all", reason: "ai_not_offered", evidence: "- Own visa sponsorship" });
  expect(decideLabel(base())).toEqual({ label: "open_to_all", reason: "no_offer", evidence: null });
});
```

In `label-job.test.ts`, add these tests:
```ts
import { fingerprint } from "./ai-check";

const offerAd = { title: "Software Engineer", description_text: "Visa sponsorship: We do sponsor visas!" };
const offerHash = fingerprint("Job title: Software Engineer\n\nVisa sponsorship: We do sponsor visas!");
const answers = (result: "offered" | "not_offered" | "unclear" | "failed", evidence: string | null) => (h: string) => (h === offerHash ? { result, evidence } : null);

it("waits for the AI check before an offer counts: Open to all until then (design §7)", () => {
  expect(labelJob(offerAd, sponsor)).toMatchObject({ label: "open_to_all", label_reason: "awaiting_check", label_evidence: null, check_hash: offerHash });
});

it("labels Sponsorship offered once Sonnet confirms, quoting Sonnet", () => {
  expect(labelJob(offerAd, sponsor, answers("offered", "Visa sponsorship: We do sponsor visas!"))).toMatchObject({ label: "sponsorship_offered", label_reason: "ai_offered", label_evidence: "Visa sponsorship: We do sponsor visas!" });
});

it("labels Open to all when the AI says not offered, unclear or failed", () => {
  expect(labelJob(offerAd, sponsor, answers("not_offered", "- Own visa sponsorship"))).toMatchObject({ label: "open_to_all", label_reason: "ai_not_offered", label_evidence: "- Own visa sponsorship" });
  expect(labelJob(offerAd, sponsor, answers("unclear", null))).toMatchObject({ label: "open_to_all", label_reason: "ai_unclear" });
  expect(labelJob(offerAd, sponsor, answers("failed", null))).toMatchObject({ label: "open_to_all", label_reason: "ai_failed" });
});
```

Change these existing expectations, which now go through the check:
- In the first test's `toEqual`, add `check_hash: null`. That ad has no visa words.
- Rewrite "labels an ad that offers sponsorship Sponsorship offered" as the confirmed-offer test above, or delete it, since the new test covers it.
- In "reads NHS Jobs ads by their own rules", the line `expect(labelJob({ ...job, system: "greenhouse" }, sponsor).label).toBe("sponsorship_offered")` becomes:
  ```ts
  expect(labelJob({ ...job, system: "greenhouse" }, sponsor).label_reason).toBe("awaiting_check");
  ```
  Outside NHS Jobs, the AI decides.
- The Teaching Vacancies test stays as it is. Teaching Vacancies never goes to the AI.

**Step 2: code**
- **`sponsorship.ts`:** widen the type to
  ```ts
  reason?: "nhs_notice" | "nhs_low_band" | "ai_offered" | "ai_not_offered" | "ai_unclear" | "ai_failed" | "awaiting_check"
  ```
- **`decide.ts`:** change the last line to
  ```ts
  return open(sponsorship.reason ?? "no_offer", sponsorship.evidence);
  ```
  Rule "none" results always carry `evidence: null`, so today's labels don't change.
- **`label-job.ts`:**
```ts
import { checkFor, type StoredAnswer } from "./ai-check";
import type { Sponsorship } from "./sponsorship";

export const LABELLER_VERSION = "2026-12-08";

const AI_REASON = { offered: "ai_offered", not_offered: "ai_not_offered", unclear: "ai_unclear", failed: "ai_failed" } as const;
// The AI's final answer, as the labeller's sponsorship reading (design §7).
function fromAnswer(answer: StoredAnswer | null): Sponsorship {
  if (!answer) return { result: "none", evidence: null, reason: "awaiting_check" };
  return { result: answer.result === "offered" ? "offered" : "none", evidence: answer.evidence, reason: AI_REASON[answer.result] };
}

// answerFor: the stored final answer for an ad text's fingerprint, for the current CHECK_VERSION.
export function labelJob(job: {...as now}, sponsor: { rating: string | null }, answerFor: (hash: string) => StoredAnswer | null = () => null) {
  ...
  const rules = nhs ? readNhsSponsorship(job.title, job.description_text) : readSponsorship(job.description_text);
  const check = checkFor(job, sponsor, rules);
  const decision = decideLabel({ sponsor, sponsorship: check ? fromAnswer(answerFor(check.hash)) : rules });
  return { ...as now, check_hash: check?.hash ?? null, rules_version: LABELLER_VERSION };
}
```
`check_hash` becomes a column only in Task 9, so `labelJobs` can't store it yet. Run the pure label tests here:
```
npx vitest run src/lib/label/label-job.test.ts src/lib/label/decide.test.ts
```
`store.db.test.ts` is expected to fail until Tasks 9–10, because its "We do sponsor visas!" job now waits for a check. That's the only expected failure; note it in the task notes. If TypeScript or Drizzle rejects the unknown `check_hash` key in `labelJobs`'s update, leave it until Task 10. Don't work around it.

Also update the comment above `labelJob`: labels are reproducible from the stored ad text, the labeller version and the stored AI answer.

---

## Task 8. Job page wording

**Files:** `src/lib/jobs/labels.ts` and `labels.test.ts`.

**Step 1: failing test**
```ts
it("explains AI-checked labels without mentioning AI (design §7)", () => {
  expect(explainLabel({ reason: "ai_offered", evidence: "Visa sponsorship is available." })).toEqual({ text: "The ad says the employer can sponsor a visa.", quote: "Visa sponsorship is available." });
  expect(explainLabel({ reason: "ai_not_offered", evidence: "- Own visa sponsorship" })).toEqual({ text: "The ad doesn't say the employer can sponsor a visa.", quote: "- Own visa sponsorship" });
  const unclear = { text: "The ad's wording on visa sponsorship isn't clear, so we don't list it as offering sponsorship.", quote: null };
  expect(explainLabel({ reason: "ai_unclear", evidence: "x" })).toEqual(unclear);
  expect(explainLabel({ reason: "ai_failed", evidence: null })).toEqual(unclear);
  expect(explainLabel({ reason: "awaiting_check", evidence: null })).toEqual({ text: "We're still checking what this ad says about visa sponsorship.", quote: null });
});
```

**Step 2: code.** Add the cases to the `switch`:
- `ai_offered` goes with `sponsorship_offered`;
- `ai_not_offered` returns the default text with the evidence;
- `ai_unclear` and `ai_failed` return the unclear text;
- `awaiting_check` returns the waiting text.

Leave the `default` as it is. Run the test, then `npm test`. The only expected failure is still `store.db.test.ts`.

---

## Task 9. Schema and migration (then a founder checkpoint)

**Files:** `src/db/schema.ts`, `src/db/schema.test.ts`, and a new folder under `drizzle/`.

**Step 1: failing tests** (`schema.test.ts`)
- "has exactly the 9 approved tables" becomes 10, with `sponsorship_checks` added. Rename the test to match.
- Add these tests:
```ts
it("stores one AI check per ad text and check version", () => {
  expect(uniqueCols("sponsorship_checks")).toContainEqual("text_hash,check_version");
  expect(checkSql("sponsorship_checks", "sponsorship_checks_result_check")).toContain("'failed'");
  expect(checkSql("sponsorship_checks", "sponsorship_checks_waiting_for_check")).toContain("'sonnet'");
});
it("records each job's check fingerprint and when a lost post was withdrawn", () => {
  expect(column("jobs", "check_hash").notNull).toBe(false);
  expect(column("jobs", "channel_withdrawn_at").notNull).toBe(false);
});
it("records AI check runs", () => expect(checkSql("runs", "runs_kind_check")).toContain("'checks'"));
```
Copy the helper style already in the file. The RLS test already covers the new table.

**Step 2: schema**
```ts
export const RUN_KINDS = [...existing, "checks"] as const;
export const CHECK_STAGES = ["haiku", "sonnet"] as const;
export const CHECK_RESULTS = ["offered", "not_offered", "unclear", "failed"] as const;

// In jobs, after content_hash:
    // Fingerprint of the text the AI sponsorship check reads (src/lib/label/ai-check.ts); empty when
    // the rules settle the label alone.
    check_hash: text(),
// After channel_message_id:
    // When the channel post was deleted or edited (or handed to the founder) because the job lost
    // Sponsorship offered (founder 2026-12-08).
    channel_withdrawn_at: ts(),
// jobs indexes: index("jobs_live_check_hash_idx").on(t.check_hash).where(sql`${t.closed_at} is null and ${t.check_hash} is not null`)

// ── C. AI sponsorship checks (design 2026-12-08) ──
export const sponsorship_checks = pgTable.withRLS(
  "sponsorship_checks",
  {
    // Internal row ID (batch requests use "check-<id>").
    id: id(),
    // SHA-256 of the exact text sent: job title plus description.
    text_hash: text().notNull(),
    // CHECK_VERSION when this check was made.
    check_version: text().notNull(),
    // Which model reads next (haiku or sonnet); empty once the answer is final.
    waiting_for: text(),
    // The batch the next reading was sent in; empty until it is sent.
    batch_id: text(),
    // Failed attempts at the current reading (errors, cut-off or unreadable replies).
    attempts: integer().notNull().default(0),
    // The last failure, if any.
    last_error: text(),
    // Every reading so far: stage, decision, confidence, quote, whether the quote passed, error, cost.
    readings: jsonb().notNull().default([]),
    // The final answer: offered, not_offered, unclear or failed (empty until final).
    result: text(),
    // The quote behind the final answer, only if it passed the quote check.
    evidence: text(),
    created_at: createdAt(),
    finished_at: ts(),
  },
  (t) => [
    unique().on(t.text_hash, t.check_version),
    index("sponsorship_checks_batch_idx").on(t.batch_id).where(sql`${t.batch_id} is not null`),
    check("sponsorship_checks_waiting_for_check", oneOf(t.waiting_for, CHECK_STAGES)),
    check("sponsorship_checks_result_check", oneOf(t.result, CHECK_RESULTS)),
  ],
);
```
Run `npx vitest run src/db/schema.test.ts`. Expected: it passes. Then run `npm run db:generate` and read the generated `migration.sql`. It should do only these things:
- create `sponsorship_checks` with RLS enabled;
- add the two `jobs` columns and the index;
- replace `runs_kind_check`.

**Step 3: founder checkpoint.** Ask the founder to run `npm run db:migrate`, and wait for their reply. Every database test from here on needs the new table and columns.

The columns can be empty, so the live site is unaffected. The table is unused until the push.

---

## Task 10. `labelJobs` reads stored answers

**Files:** `src/lib/label/store.ts` and `store.db.test.ts`.

**Step 1: failing tests** (`store.db.test.ts`)
- **Update "labels unlabelled jobs".** Job `b` ("We do sponsor visas!", greenhouse, A-rated) now expects:
  ```ts
  { label: "open_to_all", label_reason: "awaiting_check", check_hash: <fingerprint of "Job title: Software Engineer\n\nWe do sponsor visas!"> }
  ```
  `by_label` becomes `{ open_to_all: 3 }`.
- **Add this test:**
```ts
it("uses the stored AI answer for the job's text, and keeps a confirmed job green", async () => {
  await inRollback(async (tx) => {
    const [id] = await addJobs(tx, "a", [{ title: "Software Engineer", text: "We do sponsor visas!" }]);
    const hash = fingerprint("Job title: Software Engineer\n\nWe do sponsor visas!");
    await tx.insert(sponsorship_checks).values({ text_hash: hash, check_version: CHECK_VERSION, result: "offered", evidence: "We do sponsor visas!" });
    // An answer from an older check version doesn't count (design §8).
    await tx.insert(sponsorship_checks).values({ text_hash: hash, check_version: "old", result: "not_offered" });
    await labelJobs(tx, new Date(), { jobIds: [id] });
    expect((await stored(tx, [id]))[0]).toMatchObject({ label: "sponsorship_offered", label_reason: "ai_offered", label_evidence: "We do sponsor visas!", check_hash: hash });
  });
});
```

**Step 2: code** (`store.ts`)
```ts
// Before the loop: the stored answers for the texts of the due jobs.
const hashes = [...new Set(due.map((j) => checkForJob(j, { rating: j.rating })?.hash).filter((h): h is string => !!h))];
const answers = new Map<string, StoredAnswer>();
if (hashes.length) {
  const rows = await conn
    .select({ hash: sponsorship_checks.text_hash, result: sponsorship_checks.result, evidence: sponsorship_checks.evidence })
    .from(sponsorship_checks)
    .where(and(eq(sponsorship_checks.check_version, CHECK_VERSION), inArray(sponsorship_checks.text_hash, hashes), isNotNull(sponsorship_checks.result)));
  for (const r of rows) answers.set(r.hash, { result: r.result as CheckResult, evidence: r.evidence });
}
// In the loop:
const fields = labelJob(job, { rating: job.rating }, (h) => answers.get(h) ?? null);
```
Run `npx vitest run src/lib/label`, then `npm test`. This should be fully green again.

---

## Task 11. Database side of checks

**Files:** create `src/lib/label/ai-store.ts` and `ai-store.db.test.ts`. Use `Db` from `@/lib/jobs/queries`.

**Functions.** One test each, written first.

- **`textsWithoutCheck(conn, limit)`.** Returns live jobs whose `check_hash` has no row for `CHECK_VERSION`, one per hash: `{ hash, title, description_text, system, rating }`.
  - It uses `selectDistinctOn([jobs.check_hash], …)`, joining sponsors and job_sources, with a left join to `sponsorship_checks` on hash and version, filtered to `sponsorship_checks.id is null`.
  - It orders by `check_hash, id`, then applies `limit`.
  - **Test:** two live jobs share a text, one closed job has another text, and a third text already has a check. Only the shared text is returned, and only once.
- **`addChecks(conn, rows: { hash, first: Stage }[])`.** Inserts with `waiting_for = first` and `onConflictDoNothing()`.
  - **Test:** inserting the same hash twice leaves one row.
- **`checksToSend(conn, limit)`.** Returns rows of the current version with `waiting_for` set and `batch_id` empty, ordered by id.
- **`adTexts(conn, hashes)`.** Returns a map from hash to `adText(title, description_text)`, taken from any job with that `check_hash`. Closed jobs count, since they stay 7 days.
- **`markSent(conn, ids, batchId)`.** Sets `batch_id`.
- **`batchesInFlight(conn)`.** Returns the distinct `batch_id`s with `waiting_for` set.
- **`checksInBatch(conn, batchId)`.** Returns a map from id to `{ id, text_hash, waiting_for, attempts, readings }`.
- **`saveCheck(conn, id, patch)`.** Updates one row.
- **`releaseBatch(conn, batchId)`.** Rows still waiting on that batch (no result came back) get `batch_id = null`.
- **`monthCost(conn, now)`.** Returns
  ```sql
  coalesce(sum((stats->>'cost')::numeric), 0)
  ```
  over `runs` of kind `checks` started since `date_trunc('month', now)` in UTC.
  - **Test:** a run this month with cost 1.5 and one last month with cost 9 gives 1.5.
- **`liveJobIds(conn, hashes)`.** Returns the ids of live jobs with `check_hash` in `hashes`.

**Test isolation.** The real database may hold real waiting checks and jobs. At the start of each test, inside the transaction:
```sql
update jobs set check_hash = null where check_hash is not null;
update sponsorship_checks set waiting_for = null, batch_id = null;
delete from runs where kind = 'checks';
```
It all rolls back afterwards.

Run `npx vitest run src/lib/label/ai-store.db.test.ts`, then `npm test`.

---

## Task 12. Batch client adapter

**Files:** create `src/lib/label/ai-client.ts` and `ai-client.test.ts`.

```ts
import Anthropic from "@anthropic-ai/sdk";
import type { BatchResult } from "./ai-check";

export type BatchRequest = { custom_id: string; params: Anthropic.Messages.MessageCreateParamsNonStreaming };
export type BatchClient = {
  create(requests: BatchRequest[]): Promise<string>; // the batch ID
  ended(batchId: string): Promise<boolean>;
  results(batchId: string): AsyncIterable<{ custom_id: string; result: BatchResult }>;
  cancel(batchId: string): Promise<void>;
};

// Reads ANTHROPIC_API_KEY from the environment (never logged).
export function anthropicBatches(client: Anthropic = new Anthropic()): BatchClient {
  return {
    create: async (requests) => (await client.messages.batches.create({ requests })).id,
    ended: async (id) => (await client.messages.batches.retrieve(id)).processing_status === "ended",
    async *results(id) {
      for await (const r of await client.messages.batches.results(id)) yield { custom_id: r.custom_id, result: r.result };
    },
    cancel: async (id) => void (await client.messages.batches.cancel(id)),
  };
}
```

**Test first.** Use a fake SDK-shaped object, passed as `anthropicBatches(fake as unknown as Anthropic)`. Check that:
- `create` passes the requests and returns the ID;
- `ended` is true only for `"ended"`;
- `results` yields `custom_id` and `result` pairs;
- `cancel` calls through.

If the SDK's `MessageBatchResult` isn't assignable to `BatchResult`, fix the local type. Don't cast the result away. Run the test, then `npm test`.

---

## Task 13. The check run

**Files:** create `src/lib/label/ai-run.ts` and `ai-run.db.test.ts`.

**API**
```ts
export type CheckStats = {
  sent: { haiku: number; sonnet: number };
  answers: Record<CheckResult, number>;
  relabelled: number;
  by_label: Record<string, number>;
  still_waiting: number;
  cost: number;       // this run, $
  month_cost: number; // this month including this run, $
  cap_hit: boolean;
  budget_hit: boolean;
  withdrawn: Withdrawn[];        // filled by scripts/check.ts (Task 15)
  channel: ChannelResult | null; // filled by scripts/check.ts
};
export const emptyStats = (): CheckStats => ({ ... });

export const RUN_CAP = 1500;  // requests per run (design §9)
export const BUDGET = 15;     // $ per month (design §10)

// Fills `stats` as it goes, so a failure part-way still records what happened.
export async function runCheck(conn: Db, client: BatchClient, now: Date, stats: CheckStats, opts?: { cap?: number; budget?: number; waitMs?: number; pollMs?: number; sleep?: (ms: number) => Promise<void>; clock?: () => number }): Promise<void>;
```

**Order** (design §9, steps 1–6)
1. `await labelJobs(conn, now)`. This brings old-version labels up to date and sets `check_hash`.
2. Read `monthBefore = await monthCost(conn, now)`. Set the deadline to `clock() + waitMs` (default 30 min).
3. **Loop:**
   - **Collect finished batches.** For each `batchesInFlight` where `client.ended(id)`:
     - load `checksInBatch` and `adTexts`;
     - for each result, look up the row by `custom_id` (`check-<id>`). Use `readResult(row.waiting_for, text, result)`, then `nextStep(r, row.attempts)`;
     - add `costOf(...)` to `stats.cost`;
     - append the reading (stage, decision, confidence, evidence, quote_ok, error, cost) to `readings`;
     - **final:** set `waiting_for = null`, `batch_id = null`, `result`, `evidence` and `finished_at = now`. Count it in `stats.answers`, and remember the hash.
     - **ask:** set `waiting_for = "sonnet"`, `batch_id = null`, `attempts = 0`.
     - **retry:** set `batch_id = null`. Add 1 to `attempts` if `counts`. Set `last_error`.
     - **no text** (the job was deleted): final `failed`, with `last_error` "ad no longer stored";
     - then `releaseBatch(id)`.
   - **Budget:** if `monthBefore + stats.cost >= budget`, set `budget_hit` and send nothing.
   - **Cap:** otherwise `room = cap − sent so far`. If `room <= 0`, set `cap_hit`.
   - **Send:**
     - `textsWithoutCheck(conn, room)` → recompute `checkForJob(row, row)` for each and skip any whose hash doesn't match → `addChecks`;
     - `checksToSend(conn, room)` → `adTexts`, then build requests `{ custom_id: "check-<id>", params: requestFor(row.waiting_for, text) }`, skipping rows without text;
     - if any, `batchId = await client.create(requests)`, then count `stats.sent[stage]`;
     - then `markSent`. If `markSent` throws, `await client.cancel(batchId)` and rethrow.
   - **Stop** when nothing is in flight, or when `clock() >= deadline`. Otherwise `await sleep(pollMs)` (default 60 s).
4. **Relabel** the live jobs whose hash finished this run:
   ```ts
   labelJobs(conn, now, { jobIds: await liveJobIds(conn, [...finished]), all: true })
   ```
   Set `stats.relabelled` and `stats.by_label`.
5. **Fill in the totals:** `stats.still_waiting` is the count of rows with `waiting_for` set. `stats.month_cost = monthBefore + stats.cost`. Round costs to 4 places.

**Fake client** (test file only)
```ts
// Every batch has ended by the time it is next asked about. With waitMs: 0 a run sends and stops
// without asking, which is how "not finished yet" is tested.
function fakeClient(answer: (stage: Stage, text: string) => BatchResult) {
  const batches = new Map<string, BatchRequest[]>();
  const cancelled: string[] = [];
  const stageOf = (model: string) => (model === MODELS.haiku ? "haiku" : "sonnet");
  const textOf = (r: BatchRequest) => String(r.params.messages[0].content).replace(/^<ad>\n|\n<\/ad>$/g, "");
  const client: BatchClient = {
    create: async (requests) => { const id = `batch-${batches.size + 1}`; batches.set(id, requests); return id; },
    ended: async () => true,
    results: async function* (id) { for (const r of batches.get(id)!) yield { custom_id: r.custom_id, result: answer(stageOf(r.params.model), textOf(r)) }; },
    cancel: async (id) => void cancelled.push(id),
  };
  return { client, batches, cancelled };
}
```
- Pass `sleep: async () => {}` so tests never wait.
- Inside each transaction, before seeding, run:
  ```sql
  update jobs set rules_version = '<LABELLER_VERSION>', check_hash = null where closed_at is null
  ```
  then the Task 11 isolation updates. This keeps `labelJobs` from relabelling about 20,000 real jobs inside the test.

**Tests**, one at a time, each red first:
1. **A no-answer ad goes Haiku, then Sonnet, then green.** Seed an A-rated greenhouse ad, "Candidates who may require visa sponsorship should discuss this with the hiring manager.". The rules read it as none (checked 2026-12-08), so Haiku goes first. Assert that in the test.
   - The fake doesn't have to be realistic, only consistent. Haiku answers offered at 90, quoting that sentence, and Sonnet answers offered at 95 with the same quote.
   - Expect: the job is `sponsorship_offered` / `ai_offered` with that quote; `stats.sent` is `{ haiku: 1, sonnet: 1 }`; `answers.offered` is 1; the check row has 2 readings; `stats.cost > 0`.
2. **The DRW case: a rule offer goes straight to Sonnet, and "not offered" keeps it Open to all.** Seed "We do sponsor visas!" with Sonnet answering not_offered at 95, quoting "We do sponsor visas!". Expect `sent` to be `{ haiku: 0, sonnet: 1 }` and the job to be `ai_not_offered`.
3. **Haiku's confident "not offered" is final, with no Sonnet request.**
4. **What isn't finished waits for the next run.**
   - The first `runCheck` has `waitMs: 0`. It sends and stops. Expect the job to be `awaiting_check` and `still_waiting` to be 1.
   - A second `runCheck` with the same fake client and the default wait collects the result and settles the job.
5. **An expired request is sent again.** The answer function returns `{ type: "expired" }` on the first Haiku call, then an answer. Expect two Haiku requests and a final answer, with `attempts` still 0.
6. **Sonnet fails 3 times, then `failed`.** The job is `ai_failed`.
7. **The monthly budget stops new sends.** Seed a `runs` row of kind `checks` this month with `stats: { cost: 15 }`. Expect `budget_hit`, nothing sent, and the job still `awaiting_check`.
8. **The cap.** Two different ad texts with `cap: 1` give one request and `cap_hit`.
9. **The batch is cancelled if its ID can't be saved.**
   - Make `create` return `"bad\u0000id"`. Postgres rejects NUL in text, so `markSent` throws.
   - Expect `runCheck` to reject and `cancelled` to equal `["bad\u0000id"]`.
   - Then throw `Rollback` as usual. The transaction is aborted, which is fine.
10. **Every live job sharing a text is relabelled.**

Run `npx vitest run src/lib/label/ai-run.db.test.ts`, then `npm test`.

---

## Task 14. No job posted twice

**Files:** `src/lib/telegram/channel.ts` and `channel.db.test.ts`.

**Step 1: failing tests**
- **"skips a job another run claimed while this one was posting."** Seed two waiting jobs. The fake `send` sets the second job's `channel_posted_at` on its first call, as a run posting at the same time would. Expect one send, and `posted: 1`.
- **"releases the job when sending fails."** The fake `send` throws. Expect the job's `channel_posted_at` to be null again, and `error` set.

**Step 2: code.** In the loop, before the pause and send, claim the job:
```ts
// Claim the job first, so a run posting at the same time (collection, or the hourly check) can't post it too.
const [claimed] = await conn.update(jobs).set({ channel_posted_at: now }).where(and(eq(jobs.id, row.id), isNull(jobs.channel_posted_at))).returning({ id: jobs.id });
if (!claimed) continue;
```
- **If the send fails:** `await conn.update(jobs).set({ channel_posted_at: null }).where(eq(jobs.id, row.id));` before `break`.
- **If it succeeds:** set only `channel_message_id`.
- Update the header comment to say so.

Run the channel tests, then `npm test`.

---

## Task 15. Withdrawing posts of jobs that lost the label

**Files:**
- `src/lib/telegram/send.ts` and `send.test.ts`;
- create `src/lib/telegram/withdraw.ts` and `withdraw.db.test.ts`.

**Step 1: Telegram calls.**
- Test first with a fake fetch, as `send.test.ts` already does.
- `deleteTelegram({ token, chatId, messageId })` posts to `/deleteMessage` with `{ chat_id, message_id }`.
- `editTelegram({ token, chatId, messageId, html })` posts to `/editMessageText` with `{ chat_id, message_id, text, parse_mode: "HTML", link_preview_options: { is_disabled: true } }`.
- Both throw `Telegram: <description>` on failure, and never include the token.
- Share one small private helper between the two new functions. Leave `sendTelegram` as it is.

**Step 2: `withdrawLostPosts(conn, ops, now)`**
```ts
export type Withdrawn = { id: number; title: string; employer: string; message_id: number | null; outcome: "deleted" | "edited" | "needs_you" | "failed"; error?: string };
export type ChannelOps = { remove(messageId: number): Promise<void>; edit(messageId: number, html: string): Promise<void> };
export const DELETE_WITHIN_MS = 47 * 3_600_000; // Telegram allows deleting only within 48 hours

// The notice an old post is replaced with (founder 2026-12-08).
export const withdrawnPost = (title: string, employer: string) =>
  ["⚪ <b>No longer listed as offering sponsorship</b>", "", `<b>${escapeHtml(title)}</b>`, `🏢 ${escapeHtml(employer)}`, "", "This job no longer lists visa sponsorship."].join("\n");
```
**Selection:**
- `channel_posted_at` is set, `channel_withdrawn_at` is empty, and `label` is set and isn't `sponsorship_offered`;
- `label_reason` isn't `awaiting_check`, because the answer isn't in yet;
- the employer comes from `brand` via `fromJobs`.

**Per job:**
- **No message ID:** outcome `needs_you`, and set `channel_withdrawn_at`.
- **Under 47 hours old:** try `remove`, giving `deleted`.
- **Otherwise, or if remove throws:** try `edit` with the notice, giving `edited`.
- **If edit throws:** outcome `failed` with the error, and leave `channel_withdrawn_at` empty so the next run tries again.
- **Success:** set `channel_withdrawn_at = now`.

**DB tests, red first.** Isolate with:
```sql
update jobs set channel_withdrawn_at = now() where channel_posted_at is not null
```
Then cover:
- a lost job posted 1 hour ago is deleted;
- one posted 3 days ago is edited, and the notice contains its title and employer;
- a failed delete falls back to an edit;
- a failed edit is reported as failed, not marked, and tried again on the next call;
- a job with no message ID is `needs_you` and marked;
- `awaiting_check`, still-offered and already-withdrawn jobs are untouched;
- a second call does nothing.

Run the tests, then `npm test`.

---

## Task 16. Run report, and when to send it

**Files:** `src/lib/telegram/run-report.ts`, `run-report.test.ts` and `scripts/notify.ts`.

**Step 1: failing tests**
- **`runReport` for kind `checks`**, when it succeeded, shows:
  ```
  Answers: 3 offered, 10 not offered, 1 unclear, 0 failed
  Sent: 12 to Haiku, 5 to Sonnet; 0 still waiting
  Relabelled: 3 Sponsorship offered, 11 Open to all
  Channel: 3 posted, 0 waiting
  Cost: $0.12 this run, $1.84 this month
  ```
  plus a warning line for `budget_hit` ("Monthly budget reached: nothing new sent") and for `cap_hit` ("Per-run cap reached: the rest goes in the next run").
- **The lost-label list is shown even when the run failed**, under "Lost Sponsorship offered:", one line per job with its outcome:
  - "post deleted";
  - "post edited";
  - "⚠️ delete it by hand (message ID unknown)";
  - "⚠️ edit failed, will retry: <error>".
- **`shouldReport(input)`** is true when the outcome isn't success, the run is missing or failed, or the kind isn't `checks`. For a successful `checks` run, it is true only if at least one of these holds:
  - answers arrived;
  - jobs were relabelled;
  - posts were withdrawn;
  - jobs were posted;
  - the channel had an error;
  - the budget or the cap was hit.

**Step 2: code.**
- Add the `checks` branch to `details`.
- In `runReport`, append the withdrawn lines for `checks` whether or not it failed.
- Export `shouldReport`.
- In `notify.ts`, after reading the run:
  ```ts
  if (!shouldReport({...})) return console.log("Nothing happened: no report sent.");
  ```
- Add `checks` to the kinds in the header comment.

Run the tests, then `npm test`.

---

## Task 17. `npm run check`, and the label dry run

**Files:** create `scripts/check.ts`. Edit `package.json` (`"check": "tsx --env-file-if-exists=.env.local scripts/check.ts"`) and `scripts/label.ts`.

`scripts/check.ts` follows the pattern of `scripts/collect.ts`:
```
//   npm run check                    dry run: what would be sent, and which posts would be withdrawn; no AI calls, writes nothing
//   npm run check -- --apply         run the check (needs ANTHROPIC_API_KEY)
//   options: --max=1500 (requests this run), --wait=30 (minutes to wait for batches)
```

**Apply mode**
1. Insert a `runs` row of kind `checks`, then `stats = emptyStats()`.
2. **The AI part.** If `ANTHROPIC_API_KEY` is missing, fail with "ANTHROPIC_API_KEY is not set". Otherwise run `runCheck(db, anthropicBatches(), new Date(), stats, { cap, waitMs })`. Catch any error into `aiError`.
3. **Telegram.** If `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHANNEL_ID` are set, these run whatever happened in step 2, and each catches its own error into stats:
   - `stats.withdrawn = await withdrawLostPosts(db, { remove: …deleteTelegram, edit: …editTelegram }, new Date())`;
   - `stats.channel = await postNewJobs(db, send, new Date(), { deadline: startedAt + 40 min })`.
4. **Finish** with `failed` and `aiError` if there was one, otherwise `succeeded`. Stats are always saved. Add `minutes` like collection does.

**Dry run** (read-only; no API key needed)
- Load live non-NHS, non-Teaching Vacancies jobs with their rating, as `scripts/label.ts` does. Compute `checkForJob` for each.
- Count distinct hashes by first stage that have no row for `CHECK_VERSION`.
- Count waiting rows, and this month's cost.
- Count posted jobs whose label isn't Sponsorship offered and whose reason isn't `awaiting_check`. These are the posts that would be withdrawn.
- Print it all.

**`scripts/label.ts` dry run.** Load the stored answers for the jobs' hashes, using the same query as Task 10, and pass `answerFor` to `labelJob`. Otherwise every AI-path job shows as waiting.

**Verification**
- Run `npm run check` against the real database. It is read-only. Note the counts in the task notes: they should be about 1,100 texts, mostly Haiku, and about 260 for Sonnet.
- Also note the withdrawal count. If it is much higher than the five known jobs plus a few, report it to the founder before Task 21. It may be older posts that earlier rule changes already moved to Open to all.

---

## Task 18. `npm run check:eval`

**Files:** create `scripts/check-eval.ts`, and add `"check:eval"` to `package.json`.

**What it does**
- **Choose entries.** It reads `src/lib/label/sponsorship.checkset.json` and keeps only the entries production would send: `readSponsorship(text)` isn't denied, and the text has visa words.
- **First readings.** The text is `adText("", entry.text)`. Entries the rules call offers go to Sonnet first; the rest go to Haiku. The custom ID is `eval-<index>`.
- **Wait and follow up.** It polls every 30 s with no time limit until the batch ends. It sends the Sonnet follow-ups and retries that `nextStep` calls for, until every entry has a final answer.
- **Report.**
  - It prints one line per entry where the final answer differs from `expected`, treating `denied` and `none` both as "not offered". It shows the ads, expected, got and quote.
  - It prints the totals and the cost.
  - It exits with code 1 if any final `offered` has `expected` other than `offered`.

**No unit test.** It is a by-hand tool over pure functions that are already tested. Say so in its header comment.

**Verification.** Run it once (about $0.50), only with the founder's OK. Record:
- the number of wrong offers, which must be 0;
- the misses, which are expected to include Omnea-style cases, artifacts of the check set storing only some of each ad.

---

## Task 19. The workflow

**Files:** create `.github/workflows/sponsorship-check.yml`.
```yaml
# Hourly AI sponsorship check (design: docs/superpowers/specs/2026-12-08-ai-sponsorship-check-design.md):
# reads finished batches, sends new and edited ads, relabels, withdraws lost posts, posts confirmed jobs.
# Its own concurrency group: sharing collect-jobs would let a queued check cancel a waiting collection.
name: Sponsorship check

on:
  schedule:
    - cron: "15 * * * *"
  workflow_dispatch:

permissions:
  contents: read

concurrency:
  group: sponsorship-check
  cancel-in-progress: false

jobs:
  check:
    runs-on: ubuntu-latest
    timeout-minutes: 45
    steps:
      - run: echo "STARTED_AT=$(date -u +%Y-%m-%dT%H:%M:%SZ)" >> "$GITHUB_ENV"
      - uses: actions/checkout@v5
      - uses: actions/setup-node@v5
        with:
          node-version: 26
          cache: npm
      - run: npm ci
      - name: Check sponsorship labels
        run: npm run check -- --apply --wait=30
        env:
          DATABASE_URL: ${{ secrets.DATABASE_URL }}
          ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
          TELEGRAM_BOT_TOKEN: ${{ secrets.TELEGRAM_BOT_TOKEN }}
          TELEGRAM_CHANNEL_ID: ${{ secrets.TELEGRAM_CHANNEL_ID }}
      - name: Report to Telegram
        if: always()
        run: npm run notify -- --kind=checks --outcome=${{ job.status }} --since="$STARTED_AT"
        env:
          DATABASE_URL: ${{ secrets.DATABASE_URL }}
          TELEGRAM_BOT_TOKEN: ${{ secrets.TELEGRAM_BOT_TOKEN }}
          TELEGRAM_CHAT_ID: ${{ secrets.TELEGRAM_CHAT_ID }}
```
Compare it with `collect-jobs.yml` for the action versions and node version, which must be the same.

---

## Task 20. Documents

- **Blueprint §4.** Under "Code first, minimal AI", add: "First approved use (founder, 2026-12-07): the sponsorship check, `docs/superpowers/specs/2026-12-08-ai-sponsorship-check-design.md`."
- **Blueprint §5:**
  - change the reproducibility line to: "Every label must be reproducible from the stored ad text, the labeller version, and the stored AI answer for that text and check version.";
  - under "Labeller as built", add a short bullet on the AI check (who reads what, refusals final, Sponsorship offered only on Sonnet's confirmation), linking the design.
- **Blueprint §8 hosting:** add "the AI sponsorship check every hour" to the GitHub Actions list.
- **README:**
  - add `ANTHROPIC_API_KEY` ("The AI sponsorship check (scripts and the hourly workflow)") to the `.env.local` table;
  - add it to the repository-secrets sentence;
  - add `npm run check` and `npm run check:eval` to the commands table.

---

## Task 21. Final verification and handoff

1. **Fresh evidence, all in this session:**
   - `npm test`: all green; report the count;
   - `npm run lint`: clean;
   - `npm run build`: succeeds;
   - `npm run check`: dry-run counts, as in Task 17.
2. **Check against the design's anti-goals:**
   - grep for every place a job can become `sponsorship_offered`. It should only be NHS Jobs and Teaching Vacancies rules, or `ai_offered`;
   - confirm nothing prints the API key.
3. **Delete any throwaway files.**
4. **Hand over to the founder, with the rollout from design §12:**
   1. Add `ANTHROPIC_API_KEY` as a GitHub repository secret. Confirm the Console limit ($20 recommended) and the balance.
   2. Check the migration was already run in Task 9.
   3. Commit and push:
      ```
      git add .
      git commit -m "Check sponsorship offers with AI before labelling them"
      git push
      ```
   4. Start "Sponsorship check" by hand in the Actions tab. Rule offers show as Open to all for about 20–40 minutes until it finishes.
   5. Read the report. It lists the lost posts, including the five known wrong jobs, and what happened to each.
