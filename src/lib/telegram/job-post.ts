// One Sponsorship offered job as a Telegram channel post (founder 2026-11-30: post jobs as they
// arrive, linking to the employer's own apply page while the site isn't live; 2026-12-01: only
// Sponsorship offered jobs).
import { formatJobTypes, formatPlaces, formatSalary } from "@/lib/jobs/format";
import { readRequirements } from "@/lib/jobs/requirements";
import { escapeHtml } from "./send";

export type PostJob = {
  title: string;
  employer: string;
  locations: string[];
  is_remote: boolean;
  salary_min: number | null;
  salary_max: number | null;
  employment_types: string[];
  contract_months: number | null;
  hours_text: string | null;
  apply_url: string;
  label_evidence: string | null; // the ad's offer of sponsorship
  description_text: string; // for what the ad asks of candidates
  min_years_experience: number | null;
};

const QUOTE_LENGTH = 200;
// NHS Jobs' and Teaching Vacancies' ads are reused under this licence, which asks for this wording.
const OGL_CREDIT = 'Contains public sector information licensed under the <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/">Open Government Licence v3.0</a>.';

// Public job sites whose ads we reuse, by the address of their job pages.
const JOB_SITES: [RegExp, string][] = [
  [/^https:\/\/[^/]*\bjobs\.nhs\.uk\//, "NHS Jobs"],
  [/^https:\/\/teaching-vacancies\.service\.gov\.uk\//, "Teaching Vacancies"],
];

export function jobPost(job: PostJob): string {
  const site = JOB_SITES.find(([address]) => address.test(job.apply_url))?.[1];
  const salary = formatSalary(job.salary_min, job.salary_max);
  const typeAndHours = [formatJobTypes(job.employment_types, job.contract_months), job.hours_text].filter(Boolean).join(", ");
  const asks = readRequirements(job.description_text, job.min_years_experience);
  // The ad's own words offering sponsorship.
  const why = job.label_evidence && `💬 “${escapeHtml(shorten(job.label_evidence.trim()))}”`;
  return [
    "🟢 <b>Sponsorship offered</b>",
    "",
    `<b>${escapeHtml(job.title)}</b>`,
    `🏢 ${escapeHtml(job.employer)}`,
    `📍 ${escapeHtml(formatPlaces(job.locations, job.is_remote))}`,
    ...(salary ? [`💷 ${salary}`] : []),
    ...(typeAndHours ? [`🕒 ${escapeHtml(typeAndHours)}`] : []),
    ...(asks.length ? [`🎓 Asks for: ${escapeHtml(asks.join(", "))}`] : []),
    ...(why ? ["", why] : []),
    "",
    `👉 <a href="${escapeHtml(job.apply_url).replace(/"/g, "&quot;")}">Apply on ${site ?? "the employer’s site"}</a>`,
    ...(site ? [OGL_CREDIT] : []),
  ].join("\n");
}

const shorten = (s: string) => (s.length <= QUOTE_LENGTH ? s : `${s.slice(0, QUOTE_LENGTH - 1).trimEnd()}…`);
