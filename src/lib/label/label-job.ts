// Reads one ad and works out everything the jobs table stores about it, label included.
// Pure: the same ad, employer and rule set always give the same result (blueprint: labels must be
// reproducible from the stored ad text and the rule version).
import { readCategory } from "./category";
import { decideLabel } from "./decide";
import { readJobType } from "./job-type";
import { matchOccupation, type OccupationIndex } from "./occupation";
import { readSalary } from "./salary";
import { readSponsorship } from "./sponsorship";

export type LabelContext = { version: string; rules: { general_threshold: number; new_entrant_threshold: number }; index: OccupationIndex };

export function labelJob(job: { title: string; description_text: string; listed_salary?: string | null }, sponsor: { rating: string | null; routes: string[] }, ctx: LabelContext) {
  const jobType = readJobType(job.title, job.description_text);
  // The salary the hiring system lists apart from the ad comes first (founder 2026-11-30).
  const listed = job.listed_salary ? readSalary(job.listed_salary, jobType.hours_per_week) : null;
  const salary = listed ?? readSalary(`${job.title}\n${job.description_text}`, jobType.hours_per_week);
  const occupation = matchOccupation(job.title, ctx.index);
  const soc_code = occupation.result === "matched" ? occupation.occupation.soc_code : null;
  const decision = decideLabel({ sponsor, sponsorship: readSponsorship(job.description_text), occupation, salary, jobType, rules: ctx.rules });

  return {
    category: readCategory(job.title, soc_code),
    salary_text: salary?.text ?? null,
    salary_min: salary?.min ?? null,
    salary_max: salary?.max ?? null,
    hours_text: jobType.hours_text,
    hours_per_week: jobType.hours_per_week === null ? null : String(jobType.hours_per_week), // numeric column
    employment_types: jobType.employment_types,
    contract_months: jobType.contract_months,
    seniority: jobType.seniority,
    min_years_experience: jobType.min_years_experience,
    soc_code,
    label: decision.label,
    label_reason: decision.reason,
    label_evidence: decision.evidence,
    rules_version: ctx.version,
  };
}
