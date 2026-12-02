import { describe, expect, it } from "vitest";
import { labelJob } from "./label-job";
import { buildOccupationIndex } from "./occupation";

const ctx = {
  version: "r-test",
  index: buildOccupationIndex(
    [{ soc_code: "2134", is_eligible: true, going_rate: 54700, new_entrant_going_rate: 38300 }],
    [{ title_normalised: "software engineer", soc_code: "2134" }],
  ),
};
const sponsor = { rating: "a" };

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
      label: "open_to_all",
      label_reason: "no_offer",
      label_evidence: null,
      rules_version: "r-test",
    });
  });

  it("labels an ad that offers sponsorship Sponsorship offered", () => {
    const job = { title: "Software Engineer", description_text: "Visa sponsorship: We do sponsor visas!" };
    expect(labelJob(job, sponsor, ctx)).toMatchObject({ label: "sponsorship_offered", label_evidence: "Visa sponsorship: We do sponsor visas!" });
  });

  // Founder 2026-11-30: read the salary the hiring system already holds (OpenAI's Ashby board).
  it("uses the salary the hiring system lists when the ad gives none", () => {
    const job = { title: "Software Engineer", description_text: "Join our team.", listed_salary: "Salary: £194,000 - £280,000 per year" };
    expect(labelJob(job, sponsor, ctx)).toMatchObject({ salary_min: 194000, salary_max: 280000, salary_text: "£194,000 - £280,000 per year" });
  });

  it("prefers the listed salary to a figure in the ad text", () => {
    const job = { title: "Software Engineer", description_text: "Salary: £30,000 per annum", listed_salary: "Salary: £60,000 - £70,000 per year" };
    expect(labelJob(job, sponsor, ctx)).toMatchObject({ salary_min: 60000 });
  });

  it("falls back to the ad text when the listed salary can't be read", () => {
    const job = { title: "Software Engineer", description_text: "Salary: £60,000 per annum", listed_salary: null };
    expect(labelJob(job, sponsor, ctx)).toMatchObject({ salary_min: 60000 });
  });

  it("stores no occupation code when the title isn't a confident match", () => {
    expect(labelJob({ title: "Chief Vibes Officer", description_text: "" }, sponsor, ctx)).toMatchObject({ soc_code: null });
  });
});
