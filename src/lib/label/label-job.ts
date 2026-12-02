// Reads one ad and works out everything the jobs table stores about it, label included.
// Pure: the same ad and employer always give the same result (blueprint: labels must be
// reproducible from the stored ad text and the labeller version).
import { readCategory } from "./category";
import { decideLabel } from "./decide";
import { readJobType } from "./job-type";
import { readSalary } from "./salary";
import { readSponsorship } from "./sponsorship";

// Stored with each label (in jobs.rules_version). Change it whenever the labeller's code changes:
// the next collection then relabels every live job.
export const LABELLER_VERSION = "2026-12-02";

export function labelJob(job: { title: string; description_text: string; listed_salary?: string | null }, sponsor: { rating: string | null }) {
  const jobType = readJobType(job.title, job.description_text);
  // The salary the hiring system lists apart from the ad comes first (founder 2026-11-30).
  const listed = job.listed_salary ? readSalary(job.listed_salary, jobType.hours_per_week) : null;
  const salary = listed ?? readSalary(`${job.title}\n${job.description_text}`, jobType.hours_per_week);
  const decision = decideLabel({ sponsor, sponsorship: readSponsorship(job.description_text) });

  return {
    category: readCategory(job.title),
    salary_text: salary?.text ?? null,
    salary_min: salary?.min ?? null,
    salary_max: salary?.max ?? null,
    hours_text: jobType.hours_text,
    hours_per_week: jobType.hours_per_week === null ? null : String(jobType.hours_per_week), // numeric column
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
