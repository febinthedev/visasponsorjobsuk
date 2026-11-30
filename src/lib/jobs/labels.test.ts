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
  it("names every label and says what it means in one sentence", () => {
    for (const info of Object.values(LABEL_INFO)) {
      expect(info.name).toBeTruthy();
      expect(info.meaning).toMatch(/\.$/);
    }
  });

  const rules = { general_threshold: 41700, new_entrant_threshold: 33400 };
  const occupation = { title: "Programmers and software development professionals", going_rate: 54700, new_entrant_going_rate: 38300 };

  it("quotes the ad when the ad decided the label", () => {
    expect(explainLabel({ reason: "sponsorship_offered", evidence: "We do sponsor visas!", salary_min: null, occupation: null, rules })).toEqual({
      text: "The ad says the employer can sponsor a visa.",
      quote: "We do sponsor visas!",
    });
    expect(explainLabel({ reason: "sponsorship_denied", evidence: "We do not sponsor visas.", salary_min: null, occupation: null, rules }).quote).toBe("We do not sponsor visas.");
  });

  it("shows the figures when the salary decided it", () => {
    expect(explainLabel({ reason: "meets_threshold", evidence: "£85,000 - £105,000", salary_min: 85000, occupation, rules })).toEqual({
      text: "The job matches an eligible occupation (programmers and software development professionals). Its salary of at least £85,000 meets both the £41,700 general threshold and the £54,700 going rate for that occupation.",
      quote: null,
    });
    expect(explainLabel({ reason: "meets_new_entrant_threshold", evidence: "£40,000", salary_min: 40000, occupation, rules }).text).toContain("£33,400 and £38,300");
  });

  it("explains every reason the labeller can give", () => {
    const reasons = [
      "sponsorship_offered", "sponsorship_denied", "employer_not_a_rated", "no_skilled_worker_route", "occupation_not_found", "occupation_unclear",
      "occupation_not_eligible", "no_going_rate", "not_full_time", "contract_too_short", "no_salary", "meets_threshold", "meets_new_entrant_threshold",
      "salary_below_threshold",
    ];
    for (const reason of reasons) {
      expect(explainLabel({ reason, evidence: "x", salary_min: 30000, occupation, rules }).text, reason).toMatch(/\.$/);
    }
  });
});
