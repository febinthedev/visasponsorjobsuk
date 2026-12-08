// Reads one ad and works out everything the jobs table stores about it, label included.
// Pure: the same ad, employer and stored AI answer always give the same result (blueprint: labels
// must be reproducible from the stored ad text, the labeller version and the stored AI answer).
import { checkFor, type StoredAnswer } from "./ai-check";
import { readCategory } from "./category";
import { decideLabel } from "./decide";
import { readJobType } from "./job-type";
import { readNhsCategory, readNhsSponsorship } from "./nhs";
import { readSalary } from "./salary";
import { readSchoolCategory } from "./school";
import { readSponsorship, type Sponsorship } from "./sponsorship";

// Stored with each label (in jobs.rules_version). Change it whenever the labeller's code changes:
// the next collection then relabels every live job.
export const LABELLER_VERSION = "2026-12-08";

const AI_REASON = { offered: "ai_offered", not_offered: "ai_not_offered", unclear: "ai_unclear", failed: "ai_failed" } as const;

// The AI check's final answer, as the labeller's sponsorship reading (design 2026-12-08 §7).
function fromAnswer(answer: StoredAnswer | null): Sponsorship {
  if (!answer) return { result: "none", evidence: null, reason: "awaiting_check" };
  return { result: answer.result === "offered" ? "offered" : "none", evidence: answer.evidence, reason: AI_REASON[answer.result] };
}

// answerFor: the stored final answer for an ad text's fingerprint (current CHECK_VERSION), or null.
export function labelJob(
  job: { title: string; description_text: string; listed_salary?: string | null; system?: string },
  sponsor: { rating: string | null },
  answerFor: (hash: string) => StoredAnswer | null = () => null,
) {
  const jobType = readJobType(job.title, job.description_text);
  // The salary the hiring system lists apart from the ad comes first (founder 2026-11-30).
  const listed = job.listed_salary ? readSalary(job.listed_salary, jobType.hours_per_week) : null;
  const salary = listed ?? readSalary(`${job.title}\n${job.description_text}`, jobType.hours_per_week);
  const nhs = job.system === "nhs_jobs";
  const rules = nhs ? readNhsSponsorship(job.title, job.description_text) : readSponsorship(job.description_text);
  // Ads the rules can't settle alone wait for the AI check (design 2026-12-08 §5).
  const check = checkFor(job, sponsor, rules);
  const decision = decideLabel({ sponsor, sponsorship: check ? fromAnswer(answerFor(check.hash)) : rules });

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
    check_hash: check?.hash ?? null,
    rules_version: LABELLER_VERSION,
  };
}
