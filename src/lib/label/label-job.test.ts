import { describe, expect, it } from "vitest";
import { labelJob } from "./label-job";
import { buildOccupationIndex } from "./occupation";

const ctx = {
  version: "r-test",
  rules: { general_threshold: 41700, new_entrant_threshold: 33400 },
  index: buildOccupationIndex(
    [{ soc_code: "2134", is_eligible: true, going_rate: 54700, new_entrant_going_rate: 38300 }],
    [{ title_normalised: "software engineer", soc_code: "2134" }],
  ),
};
const sponsor = { rating: "a", routes: ["Skilled Worker"] };

describe("labelJob", () => {
  it("reads the ad and returns every stored field with the label", () => {
    const job = {
      title: "Senior Software Engineer - Payments",
      description_text: "About the role.\nThis is a full-time, permanent role. 37.5 hours per week.\nSalary: £65,000 - £75,000 per annum\nYou have 5+ years of experience.",
    };
    expect(labelJob(job, sponsor, ctx)).toEqual({
      category: "software_it",
      salary_text: "£65,000 - £75,000 per annum",
      salary_min: 65000,
      salary_max: 75000,
      hours_text: "37.5 hours per week",
      hours_per_week: "37.5",
      employment_types: ["full_time"],
      contract_months: null,
      seniority: "senior",
      min_years_experience: 5,
      soc_code: "2134",
      label: "likely_eligible",
      label_reason: "meets_threshold",
      label_evidence: "£65,000 - £75,000 per annum",
      rules_version: "r-test",
    });
  });

  it("stores no occupation code when the title isn't a confident match", () => {
    const r = labelJob({ title: "Chief Vibes Officer", description_text: "" }, sponsor, ctx);
    expect(r).toMatchObject({ soc_code: null, label: "open_to_all", label_reason: "occupation_not_found" });
  });
});
