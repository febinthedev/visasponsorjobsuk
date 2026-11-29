import { describe, expect, it } from "vitest";
import { decideLabel, type DecideInput } from "./decide";
import { readJobType } from "./job-type";

const SWE = { soc_code: "2134", is_eligible: true, going_rate: 54700, new_entrant_going_rate: 38300 };
const base = (extra: Partial<DecideInput> = {}): DecideInput => ({
  sponsor: { rating: "a", routes: ["Skilled Worker"] },
  sponsorship: { result: "none", evidence: null },
  occupation: { result: "matched", matched_title: "software engineer", occupation: SWE },
  salary: { text: "£60,000", min: 60000, max: 70000 },
  jobType: readJobType("Software Engineer", ""),
  rules: { general_threshold: 41700, new_entrant_threshold: 33400 },
  ...extra,
});

describe("decideLabel (blueprint section 5, in order)", () => {
  it("rule 3: a 'no sponsorship' ad can only be Open to all, even with everything else in place", () => {
    expect(decideLabel(base({ sponsorship: { result: "denied", evidence: "We do not sponsor visas." } }))).toEqual({
      label: "open_to_all",
      reason: "sponsorship_denied",
      evidence: "We do not sponsor visas.",
    });
  });

  it("only A-rated employers can get the green labels", () => {
    expect(decideLabel(base({ sponsor: { rating: "b", routes: ["Skilled Worker"] }, sponsorship: { result: "offered", evidence: "x" } }))).toMatchObject({
      label: "open_to_all",
      reason: "employer_not_a_rated",
    });
  });

  it("rule 2: an ad offering sponsorship is Sponsorship offered, even with no salary or occupation", () => {
    const input = base({ sponsorship: { result: "offered", evidence: "We do sponsor visas!" }, salary: null, occupation: { result: "not_found" } });
    expect(decideLabel(input)).toEqual({ label: "sponsorship_offered", reason: "sponsorship_offered", evidence: "We do sponsor visas!" });
  });

  it("Likely eligible needs a Skilled Worker licence", () => {
    expect(decideLabel(base({ sponsor: { rating: "a", routes: ["Creative Worker"] } }))).toMatchObject({ label: "open_to_all", reason: "no_skilled_worker_route" });
  });

  it.each([
    [{ result: "not_found" as const }, "occupation_not_found"],
    [{ result: "unclear" as const, matched_title: "accountant", codes: ["2421", "4122"] }, "occupation_unclear"],
    [{ result: "matched" as const, matched_title: "chef", occupation: { soc_code: "5434", is_eligible: false, going_rate: null, new_entrant_going_rate: null } }, "occupation_not_eligible"],
    [{ result: "matched" as const, matched_title: "nurse", occupation: { soc_code: "2231", is_eligible: true, going_rate: null, new_entrant_going_rate: null } }, "no_going_rate"],
  ])("rule 4: the occupation must be a confident, eligible match (%o)", (occupation, reason) => {
    expect(decideLabel(base({ occupation }))).toMatchObject({ label: "open_to_all", reason });
  });

  it.each([
    ["Part-time Software Engineer", "", "not_full_time"],
    ["Software Engineer", "This is a contract role, outside IR35.", "not_full_time"],
    ["Software Engineer (6 month FTC)", "", "contract_too_short"],
    ["Software Engineer - Maternity Cover", "", "contract_too_short"], // temporary with no length given
  ])("rule 4: must be full-time and permanent or 12+ months: %s %s", (title, text, reason) => {
    expect(decideLabel(base({ jobType: readJobType(title, text) }))).toMatchObject({ label: "open_to_all", reason });
  });

  it("a 12-month fixed-term contract and an unstated job type don't block", () => {
    expect(decideLabel(base({ jobType: readJobType("Software Engineer (12 month FTC)", "") })).label).toBe("likely_eligible");
    expect(decideLabel(base({ jobType: readJobType("Software Engineer", "") })).label).toBe("likely_eligible");
  });

  it("rule 4: no stated salary (or only 'up to') means not Likely eligible", () => {
    expect(decideLabel(base({ salary: null }))).toMatchObject({ label: "open_to_all", reason: "no_salary" });
    expect(decideLabel(base({ salary: { text: "up to £70,000", min: null, max: 70000 } }))).toMatchObject({ reason: "no_salary" });
  });

  it("rule 4: the lower end of the salary must meet both £41,700 and the going rate", () => {
    expect(decideLabel(base())).toEqual({ label: "likely_eligible", reason: "meets_threshold", evidence: "£60,000" });
    expect(decideLabel(base({ salary: { text: "£50,000", min: 50000, max: 50000 } })).label).not.toBe("likely_eligible"); // below £54,700
  });

  it("rule 5: meeting only £33,400 and 70% of the going rate is Likely eligible for new entrants", () => {
    expect(decideLabel(base({ salary: { text: "£40,000", min: 40000, max: 40000 } }))).toMatchObject({
      label: "likely_eligible_new_entrant",
      reason: "meets_new_entrant_threshold",
    });
  });

  it("rule 6: below both is Open to all", () => {
    expect(decideLabel(base({ salary: { text: "£30,000", min: 30000, max: 30000 } }))).toMatchObject({ label: "open_to_all", reason: "salary_below_threshold" });
  });

  it("going rates are for 37.5 hours a week: more hours raise the bar", () => {
    const jobType = readJobType("Software Engineer", "40 hours per week");
    expect(decideLabel(base({ jobType, salary: { text: "£56,000", min: 56000, max: 56000 } })).label).toBe("likely_eligible_new_entrant"); // needs £58,347
  });
});
