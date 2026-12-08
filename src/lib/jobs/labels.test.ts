import { describe, expect, it } from "vitest";
import { formatDate, formatJobTypes, formatPlaces, formatPounds, formatSalary } from "./format";
import { explainLabel, LABEL_INFO } from "./labels";

describe("format", () => {
  it("formats pounds and salary ranges", () => {
    expect(formatPounds(41700)).toBe("£41,700");
    expect(formatSalary(85000, 105000)).toBe("£85,000 to £105,000");
    expect(formatSalary(60000, 60000)).toBe("£60,000");
    expect(formatSalary(45000, null)).toBe("From £45,000");
    expect(formatSalary(null, 70000)).toBe("Up to £70,000");
    expect(formatSalary(null, null)).toBeNull();
  });

  it("formats dates the UK way, in UK time", () => {
    expect(formatDate(new Date("2026-11-28T23:30:00Z"))).toBe("28 November 2026");
    expect(formatDate(new Date("2026-07-31T23:30:00Z"))).toBe("1 August 2026"); // BST
  });
});

describe("formatPlaces", () => {
  it("drops the country, keeps up to two places and counts the rest", () => {
    expect(formatPlaces(["London, England, United Kingdom"], false)).toBe("London");
    expect(formatPlaces(["Cardiff, UK", "London, UK", "Leeds, UK"], false)).toBe("Cardiff, London and 1 more");
    expect(formatPlaces(["Edinburgh, Scotland"], false)).toBe("Edinburgh, Scotland");
  });

  it("says when a job is remote, and falls back to the country", () => {
    expect(formatPlaces(["London, UK"], true)).toBe("London or remote in the UK");
    expect(formatPlaces(["United Kingdom"], true)).toBe("Remote in the UK");
    expect(formatPlaces(["United Kingdom"], false)).toBe("United Kingdom");
  });
});

describe("formatJobTypes", () => {
  it("names job types in plain words, with the contract length", () => {
    expect(formatJobTypes(["full_time", "fixed_term"], 12)).toBe("Full-time, fixed-term (12 months)");
    expect(formatJobTypes(["early_careers"], null)).toBe("Early careers");
    expect(formatJobTypes([], null)).toBeNull();
  });
});

describe("labels", () => {
  it("has the two labels, each named and explained in one sentence (founder 2026-12-01)", () => {
    expect(Object.keys(LABEL_INFO)).toEqual(["sponsorship_offered", "open_to_all"]);
    for (const info of Object.values(LABEL_INFO)) {
      expect(info.name).toBeTruthy();
      expect(info.meaning).toMatch(/\.$/);
    }
  });

  it("quotes the ad when the ad decided the label", () => {
    expect(explainLabel({ reason: "sponsorship_offered", evidence: "We do sponsor visas!" })).toEqual({
      text: "The ad says the employer can sponsor a visa.",
      quote: "We do sponsor visas!",
    });
    expect(explainLabel({ reason: "sponsorship_denied", evidence: "We do not sponsor visas." }).quote).toBe("We do not sponsor visas.");
  });

  it("says when the ad doesn't offer sponsorship", () => {
    expect(explainLabel({ reason: "no_offer", evidence: null })).toEqual({ text: "The ad doesn't say the employer can sponsor a visa.", quote: null });
  });

  // The notice is a welcome, not a promise, and a low band isn't the employer's refusal.
  it("says what NHS Jobs ads really say", () => {
    expect(explainLabel({ reason: "nhs_notice", evidence: "Applications from…" })).toEqual({ text: "The ad says applicants who need visa sponsorship are welcome.", quote: "Applications from…" });
    expect(explainLabel({ reason: "nhs_low_band", evidence: "Band 3" })).toEqual({ text: "NHS jobs in Bands 2 to 4 usually can't be sponsored.", quote: null });
  });

  it("explains every reason the labeller can give", () => {
    for (const reason of ["sponsorship_offered", "sponsorship_denied", "employer_not_a_rated", "no_offer", "nhs_notice", "nhs_low_band"]) {
      expect(explainLabel({ reason, evidence: "x" }).text, reason).toMatch(/\.$/);
    }
  });

  // The AI sponsorship check's reasons (design 2026-12-08 §7). The page doesn't mention AI.
  it("explains AI-checked labels", () => {
    expect(explainLabel({ reason: "ai_offered", evidence: "Visa sponsorship is available." })).toEqual({
      text: "The ad says the employer can sponsor a visa.",
      quote: "Visa sponsorship is available.",
    });
    expect(explainLabel({ reason: "ai_not_offered", evidence: "- Own visa sponsorship" })).toEqual({
      text: "The ad doesn't say the employer can sponsor a visa.",
      quote: "- Own visa sponsorship",
    });
    const unclear = { text: "The ad's wording on visa sponsorship isn't clear, so we don't list it as offering sponsorship.", quote: null };
    expect(explainLabel({ reason: "ai_unclear", evidence: "x" })).toEqual(unclear);
    expect(explainLabel({ reason: "ai_failed", evidence: null })).toEqual(unclear);
    expect(explainLabel({ reason: "awaiting_check", evidence: null })).toEqual({ text: "We're still checking what this ad says about visa sponsorship.", quote: null });
  });
});
