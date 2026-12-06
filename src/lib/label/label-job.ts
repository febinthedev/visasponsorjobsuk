// Reads one ad and works out everything the jobs table stores about it, label included.
// Pure: the same ad and employer always give the same result (blueprint: labels must be
// reproducible from the stored ad text and the labeller version).
import { readCategory } from "./category";
import { decideLabel } from "./decide";
import { readJobType } from "./job-type";
import { readNhsCategory, readNhsSponsorship } from "./nhs";
import { readSalary } from "./salary";
import { readSchoolCategory } from "./school";
import { readSponsorship } from "./sponsorship";

// Stored with each label (in jobs.rules_version). Change it whenever the labeller's code changes:
// the next collection then relabels every live job.
export const LABELLER_VERSION = "2026-12-06";

export function labelJob(job: { title: string; description_text: string; listed_salary?: string | null; system?: string }, sponsor: { rating: string | null }) {
  const jobType = readJobType(job.title, job.description_text);
  // The salary the hiring system lists apart from the ad comes first (founder 2026-11-30).
  const listed = job.listed_salary ? readSalary(job.listed_salary, jobType.hours_per_week) : null;
  const salary = listed ?? readSalary(`${job.title}\n${job.description_text}`, jobType.hours_per_week);
  const nhs = job.system === "nhs_jobs";
  const sponsorship = nhs ? readNhsSponsorship(job.title, job.description_text) : readSponsorship(job.description_text);
  const decision = decideLabel({ sponsor, sponsorship });

  return {
    category: nhs ? readNhsCategory(job.title) : job.system === "teaching_vacancies" ? readSchoolCategory(job.title) : readCategory(job.title),
    salary_text: salary?.text ?? null,
    salary_min: salary?.min ?? null,
    salary_max: salary?.max ?? null,
    hours_text: jobType.hours_text,
    employment_types: jobType.employment_types,
    contract_months: jobType.contract_months,
    seniority: jobType.seniority,
    min_years_experience: jobType.min_years_experience,
    label: decision.label,
    label_reason: decision.reason,
    label_evidence: decision.evidence,
    rules_version: LABELLER_VERSION,
  };
}
