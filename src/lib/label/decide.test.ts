import { describe, expect, it } from "vitest";
import { decideLabel, type DecideInput } from "./decide";

const base = (extra: Partial<DecideInput> = {}): DecideInput => ({
  sponsor: { rating: "a" },
  sponsorship: { result: "none", evidence: null },
  ...extra,
});

describe("decideLabel (two labels, founder 2026-12-01)", () => {
  it("a 'no sponsorship' ad is Open to all", () => {
    expect(decideLabel(base({ sponsorship: { result: "denied", evidence: "We do not sponsor visas." } }))).toEqual({
      label: "open_to_all",
      reason: "sponsorship_denied",
      evidence: "We do not sponsor visas.",
    });
  });

  it("only A-rated employers can get Sponsorship offered", () => {
    expect(decideLabel(base({ sponsor: { rating: "b" }, sponsorship: { result: "offered", evidence: "x" } }))).toMatchObject({
      label: "open_to_all",
      reason: "employer_not_a_rated",
    });
  });

  it("an ad offering sponsorship is Sponsorship offered, quoting the ad", () => {
    expect(decideLabel(base({ sponsorship: { result: "offered", evidence: "We do sponsor visas!" } }))).toEqual({
      label: "sponsorship_offered",
      reason: "sponsorship_offered",
      evidence: "We do sponsor visas!",
    });
  });

  it("keeps the more exact reason when there is one", () => {
    expect(decideLabel(base({ sponsorship: { result: "offered", evidence: "x", reason: "nhs_notice" } })).reason).toBe("nhs_notice");
    expect(decideLabel(base({ sponsorship: { result: "denied", evidence: "x", reason: "nhs_low_band" } })).reason).toBe("nhs_low_band");
  });

  // Likely eligible is dropped (founder 2026-12-01): no salary or occupation can make up for a missing offer.
  it("an ad that doesn't offer sponsorship is Open to all", () => {
    expect(decideLabel(base())).toEqual({ label: "open_to_all", reason: "no_offer", evidence: null });
  });

  // The AI check's answers (design 2026-12-08 §7): the reason and the checked quote are kept.
  it("keeps the AI's reason and quote when there is no offer", () => {
    expect(decideLabel(base({ sponsorship: { result: "none", evidence: "- Own visa sponsorship", reason: "ai_not_offered" } }))).toEqual({
      label: "open_to_all",
      reason: "ai_not_offered",
      evidence: "- Own visa sponsorship",
    });
  });
});
