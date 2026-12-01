import { describe, expect, it } from "vitest";
import { buildOccupationIndex, matchOccupation } from "./occupation";

const index = buildOccupationIndex(
  [
    { soc_code: "2134", is_eligible: true, going_rate: 54700, new_entrant_going_rate: 38300 },
    { soc_code: "2133", is_eligible: true, going_rate: 54900, new_entrant_going_rate: 38400 },
    { soc_code: "2433", is_eligible: true, going_rate: 55100, new_entrant_going_rate: 38600 },
    { soc_code: "2421", is_eligible: true, going_rate: 49200, new_entrant_going_rate: 34500 },
    { soc_code: "4122", is_eligible: false, going_rate: null, new_entrant_going_rate: null },
    { soc_code: "5434", is_eligible: false, going_rate: null, new_entrant_going_rate: null },
    { soc_code: "5435", is_eligible: false, going_rate: null, new_entrant_going_rate: null },
    { soc_code: "6135", is_eligible: false, going_rate: null, new_entrant_going_rate: null },
    { soc_code: "3221", is_eligible: true, going_rate: null, new_entrant_going_rate: null },
    { soc_code: "1111", is_eligible: true, going_rate: 88100, new_entrant_going_rate: 61600 },
    { soc_code: "2132", is_eligible: true, going_rate: 55000, new_entrant_going_rate: 38500 },
    { soc_code: "2135", is_eligible: true, going_rate: 48500, new_entrant_going_rate: 34000 },
    { soc_code: "2136", is_eligible: true, going_rate: 41200, new_entrant_going_rate: 33400 },
    { soc_code: "2139", is_eligible: true, going_rate: 52300, new_entrant_going_rate: 36600 },
    { soc_code: "5242", is_eligible: false, going_rate: null, new_entrant_going_rate: null },
    { soc_code: "3552", is_eligible: false, going_rate: null, new_entrant_going_rate: null },
    { soc_code: "2412", is_eligible: true, going_rate: 51600, new_entrant_going_rate: 36100 },
  ],
  [
    { title_normalised: "software engineer", soc_code: "2134" },
    { title_normalised: "data scientist", soc_code: "2133" },
    { title_normalised: "data scientist", soc_code: "2433" },
    { title_normalised: "accountant", soc_code: "2421" },
    { title_normalised: "accountant", soc_code: "4122" },
    { title_normalised: "chef", soc_code: "5434" },
    { title_normalised: "chef", soc_code: "5435" },
    { title_normalised: "care assistant", soc_code: "6135" },
    { title_normalised: "physiotherapist", soc_code: "3221" },
    { title_normalised: "general manager", soc_code: "1111" },
    { title_normalised: "data engineer", soc_code: "2133" },
    { title_normalised: "data engineer", soc_code: "5242" },
    { title_normalised: "engineer", soc_code: "2134" },
    { title_normalised: "engineer", soc_code: "5242" },
    { title_normalised: "specialist", soc_code: "3552" },
    { title_normalised: "partner", soc_code: "2412" },
    { title_normalised: "qa engineer", soc_code: "2136" },
    { title_normalised: "finance associate", soc_code: "2433" },
  ],
);

describe("matchOccupation", () => {
  it.each([
    ["Software Engineer", "software engineer"],
    ["Senior Software Engineer - Runtime Platform, Robot Software", "software engineer"],
    ["Software Engineer II", "software engineer"],
    ["Software Engineer (Python)", "software engineer"],
    ["Lead Software Engineer | Payments", "software engineer"],
  ])("finds %s as '%s'", (title, matched) => {
    expect(matchOccupation(title, index)).toMatchObject({ result: "matched", matched_title: matched, occupation: { soc_code: "2134" } });
  });

  it("a title with several codes, all eligible, is checked against the highest going rate (no false greens)", () => {
    expect(matchOccupation("Senior Data Scientist", index)).toMatchObject({ result: "matched", occupation: { soc_code: "2433", going_rate: 55100 } });
  });

  it("a title whose codes are all ineligible is a clear 'not eligible'", () => {
    expect(matchOccupation("Chef", index)).toMatchObject({ result: "matched", occupation: { is_eligible: false } });
  });

  it("a title with eligible and ineligible codes is unclear (blueprint: no confident match)", () => {
    expect(matchOccupation("Accountant", index)).toEqual({ result: "unclear", matched_title: "accountant", codes: ["2421", "4122"] });
  });

  it("drops leading words until the rest is a known title (the job is the last words)", () => {
    expect(matchOccupation("Female Care Assistant", index)).toMatchObject({ result: "matched", matched_title: "care assistant" });
    expect(matchOccupation("Senior MSK Physiotherapist - Wakefield", index)).toMatchObject({ result: "matched", matched_title: "physiotherapist" });
  });

  it("never drops a word that changes the job (an assistant manager isn't a manager)", () => {
    expect(matchOccupation("Assistant General Manager | Edinburgh", index)).toEqual({ result: "not_found" });
    expect(matchOccupation("Deputy General Manager", index)).toEqual({ result: "not_found" });
  });

  // Modern titles missing from the 2020 index, or split with a manual trade (founder 2026-11-29).
  it.each([
    ["Senior Backend Engineer", "2134"],
    ["Staff Frontend Engineer - Payments", "2134"],
    ["Fullstack Engineer", "2134"],
    ["Full Stack Engineer (TypeScript)", "2134"],
    ["iOS Engineer", "2134"],
    ["ML Engineer", "2134"],
    ["Forward Deployed Engineer, Public Sector", "2134"],
    ["Member of Technical Staff", "2134"],
    ["AI Research Engineer", "2134"],
    ["Site Reliability Engineer", "2139"],
    ["Senior DevOps Engineer", "2139"],
    ["Data Engineer", "2133"],
    ["Data Architect", "2133"],
    ["Product Security Engineer", "2135"],
    ["Cybersecurity Engineer", "2135"],
    ["Security Analyst", "2135"],
    ["Test Automation Engineer", "2136"],
    ["Software Developer in Test", "2136"],
    ["Software Engineering Manager", "2132"],
    ["Machine Learning Engineering Manager", "2132"],
  ])("knows the modern title %s → %s", (title, code) => {
    expect(matchOccupation(title, index)).toMatchObject({ result: "matched", occupation: { soc_code: code } });
  });

  // Found 2026-12-01: dropping words down to one generic word gave confident wrong codes, such as
  // "Financial Resource Management Specialist" → sales executive and "Client Partner" → solicitor.
  it.each(["Financial Resource Management Specialist", "Senior Product Solutions Partner", "Partner", "Specialist"])(
    "a single generic word isn't a confident match: %s",
    (title) => {
      expect(matchOccupation(title, index)).toMatchObject({ result: "unclear" });
    },
  );

  it("a single word that names one job still matches, alone or after other words", () => {
    expect(matchOccupation("Chef", index)).toMatchObject({ result: "matched", matched_title: "chef" });
    expect(matchOccupation("Senior MSK Physiotherapist - Wakefield", index)).toMatchObject({ result: "matched", matched_title: "physiotherapist" });
  });

  it("reads 'Manager, Software Engineering' the usual way round, as 'software engineering manager'", () => {
    expect(matchOccupation("Senior Engineer, Software - Payments", index)).toMatchObject({ result: "matched", matched_title: "software engineer" });
    expect(matchOccupation("Manager, Software Engineering (Identity)", index)).toMatchObject({ result: "matched", occupation: { soc_code: "2132" } });
  });

  it("but not 'Associate, …': an associate's job isn't clear from the title (founder 2026-11-29)", () => {
    expect(matchOccupation("Associate, Finance (Accounts Payable)", index).result).not.toBe("matched");
  });

  it("drops a grade like C2 at the end, as it drops II", () => {
    expect(matchOccupation("QA Engineer C2", index)).toMatchObject({ result: "matched", matched_title: "qa engineer" });
  });

  it.each(["Engineering Manager", "Product Manager", "Research Engineer", "Engineer", "Physical Security Engineer"])("still doesn't guess at %s", (title) => {
    expect(matchOccupation(title, index).result).not.toBe("matched");
  });

  it("skips a leading year (\"2027 – Internship, …\")", () => {
    expect(matchOccupation("2027 – Software Engineer, Graduate", index)).toMatchObject({ result: "matched", occupation: { soc_code: "2134" } });
  });

  it("a title not in the index isn't found", () => {
    expect(matchOccupation("Chief Vibes Officer", index)).toEqual({ result: "not_found" });
  });
});
