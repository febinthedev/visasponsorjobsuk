import { describe, expect, it } from "vitest";
import { numbersFacts, roundUpFacts, slideJob } from "./facts";
import { candidate } from "./fixtures/candidate";

describe("slideJob", () => {
  it("keeps the facts a slide shows, ready to read", () => {
    expect(slideJob(candidate({ id: 7, locations: ["Barnsley", "Rotherham", "Sheffield"] }))).toEqual({
      id: 7, title: "Staff Nurse", employer: "Testtown NHS Trust", place: "Barnsley and 2 more", pay: "£32,073 to £39,043", hours: "Full-time",
      label_reason: "nhs_notice", label_evidence: expect.stringMatching(/^Applications from job seekers/),
    });
  });

  it("says when part-time is an option too, and says nothing when the ad doesn't", () => {
    expect(slideJob(candidate({ employment_types: ["full_time", "part_time", "fixed_term"] })).hours).toBe("Full-time or part-time");
    expect(slideJob(candidate({ employment_types: [] })).hours).toBeNull();
    expect(slideJob(candidate({ employment_types: ["fixed_term"] })).hours).toBeNull();
  });

  // Real ads: "(**) Charge Nurse", "***REGISTERED ...***", and quotes that start with a bullet or an emoji.
  // An emoji would also be fetched from an outside server while drawing.
  it.each([
    ["(**) Charge Nurse", "Charge Nurse"],
    ["***REGISTERED COMMUNITY GENERAL NURSE***", "REGISTERED COMMUNITY GENERAL NURSE"],
    ["- Visa sponsorship available.", "Visa sponsorship available."],
    ["✈️ Relocation support and visa sponsorship", "Relocation support and visa sponsorship"],
    ["Nurse 👩‍⚕️ wanted  🇬🇧", "Nurse wanted"],
    ["Trauma & Orthopaedics (Foot & Ankle) - 10 PA's", "Trauma & Orthopaedics (Foot & Ankle) - 10 PA's"],
  ])("tidies %s", (text, tidy) => {
    expect(slideJob(candidate({ title: text })).title).toBe(tidy);
    expect(slideJob(candidate({ label_evidence: text })).label_evidence).toBe(tidy);
  });
});

describe("roundUpFacts", () => {
  const six = Array.from({ length: 6 }, (_, i) => candidate({ id: i + 1, salary_min: 30_000 + i, system: "greenhouse" }));

  it("puts the best paid first and counts the rest on the channel", () => {
    const facts = roundUpFacts([...six, candidate({ id: 7 }), candidate({ id: 8 })], six, "nursing", null);
    expect(facts.jobs.map((j) => j.id)).toEqual([6, 5, 4, 3, 2, 1]);
    expect(facts).toMatchObject({ kind: "round_up", field: "nursing", place: null, total: 8, more: 2 });
  });

  it("needs the licence credit when one of the six is from NHS Jobs or Teaching Vacancies", () => {
    const credit = (system: string) => roundUpFacts(six, [...six.slice(1), candidate({ id: 1, system })], "nursing", null).credit;
    expect(credit("greenhouse")).toBe(false);
    expect(credit("nhs_jobs")).toBe(true);
    expect(credit("teaching_vacancies")).toBe(true);
  });
});

describe("numbersFacts", () => {
  const now = new Date("2026-12-16T10:00:00Z");
  it("keeps the five towns with the most jobs", () => {
    const towns = ["Leeds", "Leeds", "Derby", "Bath", "York", "Truro", "Hull"];
    const facts = numbersFacts(towns.map((t, i) => candidate({ id: i, locations: [t] })), now);
    expect(facts).toMatchObject({ kind: "weekly_numbers", total: 7, from: "2026-12-10", to: "2026-12-16", credit: true });
    expect(facts.towns).toHaveLength(5);
    expect(facts.towns[0]).toEqual({ name: "Leeds", n: 2 });
  });

  it("needs the credit only for jobs it counts", () => {
    const old = candidate({ posted: new Date("2026-11-01"), system: "nhs_jobs" });
    expect(numbersFacts([candidate({ system: "lever" }), old], now).credit).toBe(false);
  });
});
