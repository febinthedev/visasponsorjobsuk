// What each label means, and why a job got its label, in plain words for job seekers. The
// explanation is built from what the labeller stored (reason + evidence), so it always matches
// the rule that actually decided the label.
import { formatPounds } from "./format";
import type { Label } from "./filters";

export const LABEL_INFO: Record<Label, { name: string; short: string; meaning: string }> = {
  sponsorship_offered: { name: "Sponsorship offered", short: "Sponsorship offered", meaning: "The ad says the employer can sponsor a visa." },
  likely_eligible: {
    name: "Likely eligible",
    short: "Likely eligible",
    meaning: "The ad doesn't mention sponsorship, but the job and its salary meet the Skilled Worker visa rules.",
  },
  likely_eligible_new_entrant: {
    name: "Likely eligible for new entrants",
    short: "New entrants",
    meaning: "The salary meets the lower rate for new entrants, such as people under 26 or switching from a Student or Graduate visa.",
  },
  open_to_all: { name: "Open to all", short: "Open to all", meaning: "For people who already have the right to work in the UK." },
};

export const NEW_ENTRANT_HELP =
  "You count as a new entrant if you're under 26, switching from a Student or Graduate visa, or working towards a recognised professional qualification. Your total time on these terms can't be more than 4 years.";

type ExplainInput = {
  reason: string;
  evidence: string | null;
  salary_min: number | null;
  occupation: { title: string; going_rate: number | null; new_entrant_going_rate: number | null } | null;
  rules: { general_threshold: number; new_entrant_threshold: number };
};

export function explainLabel({ reason, evidence, salary_min, occupation, rules }: ExplainInput): { text: string; quote: string | null } {
  const occ = occupation ? occupation.title.charAt(0).toLowerCase() + occupation.title.slice(1) : "this occupation";
  const salary = salary_min !== null ? formatPounds(salary_min) : "the salary";
  const say = (text: string, quote: string | null = null) => ({ text, quote });

  switch (reason) {
    case "sponsorship_offered":
      return say("The ad says the employer can sponsor a visa.", evidence);
    case "meets_threshold":
      return say(
        `The job matches an eligible occupation (${occ}). Its salary of at least ${salary} meets both the ${formatPounds(rules.general_threshold)} general threshold and the ${formatPounds(occupation?.going_rate ?? 0)} going rate for that occupation.`,
      );
    case "meets_new_entrant_threshold":
      return say(
        `The job matches an eligible occupation (${occ}). Its salary of at least ${salary} meets the new-entrant rates of ${formatPounds(rules.new_entrant_threshold)} and ${formatPounds(occupation?.new_entrant_going_rate ?? 0)}, but not the full rates.`,
      );
    case "sponsorship_denied":
      return say("The ad says the employer won't sponsor a visa, or that you must already have the right to work in the UK.", evidence);
    case "employer_not_a_rated":
      return say("The employer's sponsor licence isn't A-rated, so it can't currently sponsor new workers.");
    case "no_skilled_worker_route":
      return say("The employer's sponsor licence doesn't cover the Skilled Worker visa.");
    case "occupation_not_found":
      return say("The job title doesn't match a Home Office occupation, so it can't be checked against the visa rules.");
    case "occupation_unclear":
      return say("The job title could mean several occupations, and not all of them can be sponsored, so it can't be checked against the visa rules.");
    case "occupation_not_eligible":
      return say(`This kind of job (${occ}) isn't on the list of occupations the Skilled Worker visa covers.`);
    case "no_going_rate":
      return say("Health and education jobs are paid on national pay scales, which aren't checked yet.");
    case "not_full_time":
      return say("The ad describes part-time, casual or contract work, which doesn't qualify for the Skilled Worker visa.", evidence);
    case "contract_too_short":
      return say("The job is temporary, or the contract is shorter than 12 months.", evidence);
    case "no_salary":
      return say("The ad doesn't state a salary, so it can't be checked against the visa thresholds.");
    case "salary_below_threshold":
      return say(`The stated salary of ${salary} is below the Skilled Worker visa thresholds for this job.`);
    default:
      return say("This job doesn't meet the checks for the other labels.");
  }
}
