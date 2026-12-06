import { describe, expect, it } from "vitest";
import { LABELLER_VERSION, labelJob } from "./label-job";

const sponsor = { rating: "a" };

describe("labelJob", () => {
  it("reads the ad and returns every stored field with the label", () => {
    const job = {
      title: "Senior Software Engineer - Payments",
      description_text: "About the role.\nThis is a full-time, permanent role. 37.5 hours per week.\nSalary: £65,000 - £75,000 per annum\nYou have 5+ years of experience.",
    };
    expect(labelJob(job, sponsor)).toEqual({
      category: "software_it",
      salary_text: "£65,000 - £75,000 per annum",
      salary_min: 65000,
      salary_max: 75000,
      hours_text: "37.5 hours per week",
      employment_types: ["full_time"],
      contract_months: null,
      seniority: "senior",
      min_years_experience: 5,
      label: "open_to_all",
      label_reason: "no_offer",
      label_evidence: null,
      rules_version: LABELLER_VERSION,
    });
  });

  it("labels an ad that offers sponsorship Sponsorship offered", () => {
    const job = { title: "Software Engineer", description_text: "Visa sponsorship: We do sponsor visas!" };
    expect(labelJob(job, sponsor)).toMatchObject({ label: "sponsorship_offered", label_evidence: "Visa sponsorship: We do sponsor visas!" });
  });

  // "May be eligible" counts as an offer elsewhere, but not on NHS Jobs (founder 2026-12-03).
  it("reads NHS Jobs ads by their own rules", () => {
    const job = { title: "Staff Nurse", description_text: "Agenda for change, Band 5\nThis role may be eligible for sponsorship under the Skilled Worker route." };
    expect(labelJob({ ...job, system: "nhs_jobs" }, sponsor).label).toBe("open_to_all");
    expect(labelJob({ ...job, system: "greenhouse" }, sponsor).label).toBe("sponsorship_offered");
    expect(labelJob({ title: "Consultant Cardiologist", description_text: "Band 3", system: "nhs_jobs" }, sponsor)).toMatchObject({ category: "healthcare", label_reason: "nhs_low_band" });
  });

  // The school's own answer on Teaching Vacancies decides, either way (2026-12-06).
  it("reads Teaching Vacancies ads by the school's visa answer, and files school roles under education", () => {
    const ad = (answer: string) => ({ title: "Cover Supervisor", description_text: `Contract type: Permanent\nVisa sponsorship: ${answer}`, system: "teaching_vacancies" });
    expect(labelJob(ad("Skilled Worker visas can be sponsored"), sponsor)).toMatchObject({ label: "sponsorship_offered", category: "education" });
    expect(labelJob(ad("Visas cannot be sponsored"), sponsor)).toMatchObject({ label: "open_to_all", label_reason: "sponsorship_denied" });
  });

  // Founder 2026-11-30: read the salary the hiring system already holds (OpenAI's Ashby board).
  it("uses the salary the hiring system lists when the ad gives none", () => {
    const job = { title: "Software Engineer", description_text: "Join our team.", listed_salary: "Salary: £194,000 - £280,000 per year" };
    expect(labelJob(job, sponsor)).toMatchObject({ salary_min: 194000, salary_max: 280000, salary_text: "£194,000 - £280,000 per year" });
  });

  it("prefers the listed salary to a figure in the ad text", () => {
    const job = { title: "Software Engineer", description_text: "Salary: £30,000 per annum", listed_salary: "Salary: £60,000 - £70,000 per year" };
    expect(labelJob(job, sponsor)).toMatchObject({ salary_min: 60000 });
  });

  it("falls back to the ad text when the listed salary can't be read", () => {
    const job = { title: "Software Engineer", description_text: "Salary: £60,000 per annum", listed_salary: null };
    expect(labelJob(job, sponsor)).toMatchObject({ salary_min: 60000 });
  });
});
