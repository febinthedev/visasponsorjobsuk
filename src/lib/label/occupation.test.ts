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

  it("a title not in the index isn't found", () => {
    expect(matchOccupation("Chief Vibes Officer", index)).toEqual({ result: "not_found" });
  });
});
