import { describe, expect, it } from "vitest";
import { fingerprint, type CheckResult } from "./ai-check";
import { LABELLER_VERSION, labelJob } from "./label-job";

const sponsor = { rating: "a" };

const offerAd = { title: "Software Engineer", description_text: "Visa sponsorship: We do sponsor visas!" };
const offerHash = fingerprint("Job title: Software Engineer\n\nVisa sponsorship: We do sponsor visas!");
const answers = (result: CheckResult, evidence: string | null) => (h: string) => (h === offerHash ? { result, evidence } : null);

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
      check_hash: null,
      rules_version: LABELLER_VERSION,
    });
  });

  // Design 2026-12-08 §7: an offer counts only once Sonnet confirms it.
  it("waits for the AI check before an offer counts: Open to all until then", () => {
    expect(labelJob(offerAd, sponsor)).toMatchObject({ label: "open_to_all", label_reason: "awaiting_check", label_evidence: null, check_hash: offerHash });
  });

  it("labels Sponsorship offered once Sonnet confirms, quoting Sonnet", () => {
    expect(labelJob(offerAd, sponsor, answers("offered", "Visa sponsorship: We do sponsor visas!"))).toMatchObject({
      label: "sponsorship_offered",
      label_reason: "ai_offered",
      label_evidence: "Visa sponsorship: We do sponsor visas!",
    });
  });

  it("labels Open to all when the AI says not offered, unclear or failed", () => {
    expect(labelJob(offerAd, sponsor, answers("not_offered", "- Own visa sponsorship"))).toMatchObject({
      label: "open_to_all",
      label_reason: "ai_not_offered",
      label_evidence: "- Own visa sponsorship",
    });
    expect(labelJob(offerAd, sponsor, answers("unclear", null))).toMatchObject({ label: "open_to_all", label_reason: "ai_unclear" });
    expect(labelJob(offerAd, sponsor, answers("failed", null))).toMatchObject({ label: "open_to_all", label_reason: "ai_failed" });
  });

  // "May be eligible" counts as an offer elsewhere, but not on NHS Jobs (founder 2026-12-03).
  it("reads NHS Jobs ads by their own rules", () => {
    const job = { title: "Staff Nurse", description_text: "Agenda for change, Band 5\nThis role may be eligible for sponsorship under the Skilled Worker route." };
    expect(labelJob({ ...job, system: "nhs_jobs" }, sponsor).label).toBe("open_to_all");
    // Outside NHS Jobs, the AI check decides (design 2026-12-08).
    expect(labelJob({ ...job, system: "greenhouse" }, sponsor).label_reason).toBe("awaiting_check");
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
