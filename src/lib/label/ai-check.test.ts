import { describe, expect, it } from "vitest";
import { adText, checkFor, checkForJob, costOf, fingerprint, nextStep, quoteOk, readResult, type BatchResult, type Reading } from "./ai-check";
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

describe("checkForJob", () => {
  it("reads the rules itself, for code that only has the job", () => {
    expect(checkForJob(ad("Visa sponsorship: We do sponsor visas!"), A)).toEqual(check(ad("Visa sponsorship: We do sponsor visas!")));
    expect(checkForJob(ad("We do not sponsor visas."), A)).toBeNull();
  });
});

describe("adText", () => {
  it("leaves the title line out when there is no title (check:eval sends sentences only)", () => {
    expect(adText("", "We do sponsor visas!")).toBe("We do sponsor visas!");
  });
});

describe("quoteOk (design §6)", () => {
  const text =
    "Job title: Engineer\n\nWe are hiring. Visa sponsorship is available for this role. Apply now.\n\nBenefits:\n- Relocation support, including visa sponsorship and allowance\n- Pension\n\nWe can’t sponsor  every\trole.";

  it("passes an empty quote", () => {
    expect(quoteOk(text, "")).toBe(true);
  });

  it("passes a whole sentence from the middle of a paragraph", () => {
    expect(quoteOk(text, "Visa sponsorship is available for this role.")).toBe(true);
  });

  it("passes a bullet line, with or without its bullet", () => {
    expect(quoteOk(text, "- Relocation support, including visa sponsorship and allowance")).toBe(true);
    expect(quoteOk(text, "Relocation support, including visa sponsorship and allowance")).toBe(true);
  });

  it("ignores curly quotes, extra spaces and case", () => {
    expect(quoteOk(text, "we can't sponsor every role.")).toBe(true);
  });

  it("passes a quote spanning lines", () => {
    expect(quoteOk("Visa Sponsorship:\nWe do sponsor visas!", "Visa Sponsorship:\nWe do sponsor visas!")).toBe(true);
  });

  it("fails a made-up quote", () => {
    expect(quoteOk(text, "The ad never mentions visa or sponsorship for the applicant.")).toBe(false);
  });

  it("fails a fragment cut from a refusal", () => {
    expect(quoteOk("We don't offer visa sponsorship.", "offer visa sponsorship")).toBe(false);
  });

  // The two quotes that failed in the 2026-12-08 check were clauses after a semicolon.
  it("fails a clause that starts after a semicolon", () => {
    expect(quoteOk("We welcome applicants; however, we are unable to provide visa sponsorship for this post.", "however, we are unable to provide visa sponsorship for this post.")).toBe(false);
  });
});

const TEXT = "Job title: X\n\nVisa sponsorship is available.";
const usage = { input_tokens: 1000, output_tokens: 100 };
const reply = (body: string, stop_reason = "end_turn"): BatchResult => ({ type: "succeeded", message: { stop_reason, content: [{ type: "text", text: body }], usage } });
const answer = (o: object) => reply(JSON.stringify(o));

describe("readResult", () => {
  it("reads a good answer and checks its quote", () => {
    expect(readResult("haiku", TEXT, answer({ evidence: "Visa sponsorship is available.", decision: "offered", confidence: 92 }))).toEqual({
      stage: "haiku",
      decision: "offered",
      confidence: 92,
      evidence: "Visa sponsorship is available.",
      quote_ok: true,
      usage,
    });
    expect(readResult("haiku", TEXT, answer({ evidence: "We sponsor visas.", decision: "offered", confidence: 92 }))).toMatchObject({ quote_ok: false });
  });

  it("counts a cut-off, a refusal, bad JSON, a wrong decision and an error as failed attempts", () => {
    expect(readResult("sonnet", TEXT, reply("{", "max_tokens"))).toMatchObject({ error: "cut off (max_tokens)", counts: true });
    expect(readResult("sonnet", TEXT, reply("", "refusal"))).toMatchObject({ error: "refused", counts: true });
    expect(readResult("sonnet", TEXT, reply("not json"))).toMatchObject({ error: "unreadable reply", counts: true });
    expect(readResult("sonnet", TEXT, reply("null"))).toMatchObject({ error: "unreadable reply", counts: true });
    expect(readResult("sonnet", TEXT, answer({ evidence: "", decision: "maybe", confidence: 5 }))).toMatchObject({ error: "unreadable reply", counts: true });
    expect(readResult("sonnet", TEXT, { type: "errored", error: { error: { type: "overloaded_error", message: "Overloaded" } } })).toMatchObject({
      error: "overloaded_error: Overloaded",
      counts: true,
    });
  });

  it("doesn't count an expired or cancelled request: it is just sent again", () => {
    expect(readResult("haiku", TEXT, { type: "expired" })).toEqual({ stage: "haiku", error: "expired", counts: false });
    expect(readResult("haiku", TEXT, { type: "canceled" })).toEqual({ stage: "haiku", error: "canceled", counts: false });
  });
});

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

describe("costOf (batch prices, design §10)", () => {
  it("prices each kind of token at half the standard rate", () => {
    const million = { input_tokens: 1e6, output_tokens: 1e6, cache_creation_input_tokens: 1e6, cache_read_input_tokens: 1e6 };
    expect(costOf("haiku", million)).toBeCloseTo(0.05 + 0.25 + 0.1 + 0.005);
    expect(costOf("sonnet", million)).toBeCloseTo(1 + 5 + 2 + 0.05);
    expect(costOf("sonnet", { input_tokens: 1e6, output_tokens: 0 })).toBeCloseTo(1);
    expect(costOf("sonnet", undefined)).toBe(0);
  });
});
