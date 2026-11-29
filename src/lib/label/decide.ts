// The label, applying blueprint section 5 in order. Every outcome names the rule that decided it
// (reason) and the phrase from the ad behind it (evidence), so any label can be checked.
import type { LABELS } from "@/db/schema";
import type { JobType } from "./job-type";
import type { OccupationMatch } from "./occupation";
import type { Salary } from "./salary";
import type { Sponsorship } from "./sponsorship";

export type DecideInput = {
  sponsor: { rating: string | null; routes: string[] };
  sponsorship: Sponsorship;
  occupation: OccupationMatch;
  salary: Salary | null;
  jobType: JobType;
  rules: { general_threshold: number; new_entrant_threshold: number };
};
export type Decision = { label: (typeof LABELS)[number]; reason: string; evidence: string | null };

const STANDARD_WEEK = 37.5; // going rates are for a 37.5-hour week (Appendix Skilled Worker SW 14.4)

export function decideLabel({ sponsor, sponsorship, occupation, salary, jobType, rules }: DecideInput): Decision {
  const open = (reason: string, evidence: string | null = null): Decision => ({ label: "open_to_all", reason, evidence });

  // Rule 3: "no sponsorship" overrides everything else.
  if (sponsorship.result === "denied") return open("sponsorship_denied", sponsorship.evidence);
  // The green labels need an A-rated licence (founder, 2026-11-16).
  if (sponsor.rating !== "a") return open("employer_not_a_rated");
  // Rule 2.
  if (sponsorship.result === "offered") return { label: "sponsorship_offered", reason: "sponsorship_offered", evidence: sponsorship.evidence };

  // Rules 4 and 5: Likely eligible.
  if (!sponsor.routes.includes("Skilled Worker")) return open("no_skilled_worker_route");
  if (occupation.result === "not_found") return open("occupation_not_found");
  if (occupation.result === "unclear") return open("occupation_unclear", occupation.matched_title);
  const occ = occupation.occupation;
  const occEvidence = `${occupation.matched_title} → ${occ.soc_code}`;
  if (!occ.is_eligible) return open("occupation_not_eligible", occEvidence);
  if (occ.going_rate === null || occ.new_entrant_going_rate === null) return open("no_going_rate", occEvidence);

  const types = jobType.employment_types;
  const partTime = types.includes("part_time") && !types.includes("full_time");
  if (partTime || types.includes("zero_hours") || types.includes("freelance")) return open("not_full_time", jobType.evidence);
  if (types.includes("fixed_term") && (jobType.contract_months === null || jobType.contract_months < 12)) {
    return open("contract_too_short", jobType.evidence ?? "fixed-term or temporary, length not given");
  }

  if (!salary || salary.min === null) return open("no_salary");
  const hoursFactor = (jobType.hours_per_week ?? STANDARD_WEEK) / STANDARD_WEEK;
  if (salary.min >= Math.max(rules.general_threshold, occ.going_rate * hoursFactor)) {
    return { label: "likely_eligible", reason: "meets_threshold", evidence: salary.text };
  }
  if (salary.min >= Math.max(rules.new_entrant_threshold, occ.new_entrant_going_rate * hoursFactor)) {
    return { label: "likely_eligible_new_entrant", reason: "meets_new_entrant_threshold", evidence: salary.text };
  }
  return open("salary_below_threshold", salary.text);
}
