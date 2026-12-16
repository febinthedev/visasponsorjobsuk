import type { Candidate } from "../types";

// A job that fits a post, for tests to change one thing about.
export const candidate = (change: Partial<Candidate> = {}): Candidate => ({
  id: 1,
  sponsor_id: 1,
  title: "Staff Nurse",
  employer: "Testtown NHS Trust",
  category: "healthcare",
  locations: ["Shrewsbury"],
  salary_min: 32_073,
  salary_max: 39_043,
  employment_types: ["full_time"],
  posted: new Date("2026-12-15T00:00:00Z"),
  apply_url: "https://www.jobs.nhs.uk/candidate/jobadvert/1",
  system: "nhs_jobs",
  label_reason: "nhs_notice",
  label_evidence:
    "Applications from job seekers who require current Skilled worker sponsorship to work in the UK are welcome and will be considered alongside all other applications.",
  used: false,
  ...change,
});
