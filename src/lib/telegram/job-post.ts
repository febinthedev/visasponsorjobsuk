// One job as a Telegram channel post (founder 2026-11-30: post Sponsorship offered and Likely
// eligible jobs as they arrive, linking to the employer's own apply page while the site isn't live).
import { formatPlaces, formatSalary } from "@/lib/jobs/format";
import { LABEL_INFO, NEW_ENTRANT_HELP } from "@/lib/jobs/labels";
import { readRequirements } from "@/lib/jobs/requirements";
import { escapeHtml } from "./send";

export type PostedLabel = "sponsorship_offered" | "likely_eligible" | "likely_eligible_new_entrant";
export const POSTED_LABELS: PostedLabel[] = ["sponsorship_offered", "likely_eligible", "likely_eligible_new_entrant"];

export type PostJob = {
  title: string;
  employer: string;
  locations: string[];
  is_remote: boolean;
  salary_min: number | null;
  salary_max: number | null;
  apply_url: string;
  label: PostedLabel;
  label_evidence: string | null;
  description_text: string; // for what the ad asks of candidates
  min_years_experience: number | null;
};

const MARK: Record<PostedLabel, string> = { sponsorship_offered: "🟢", likely_eligible: "🔵", likely_eligible_new_entrant: "🟣" };
const QUOTE_LENGTH = 200;

export function jobPost(job: PostJob): string {
  const salary = formatSalary(job.salary_min, job.salary_max);
  const asks = readRequirements(job.description_text, job.min_years_experience);
  // Why it has this label: the ad's own words for an offer, the rule in plain words otherwise.
  const why =
    job.label === "sponsorship_offered"
      ? job.label_evidence && `💬 “${escapeHtml(shorten(job.label_evidence.trim()))}”`
      : `ℹ️ ${LABEL_INFO[job.label].meaning}${job.label === "likely_eligible_new_entrant" ? ` ${NEW_ENTRANT_HELP}` : ""}`;
  return [
    `${MARK[job.label]} <b>${LABEL_INFO[job.label].name}</b>`,
    "",
    `<b>${escapeHtml(job.title)}</b>`,
    `🏢 ${escapeHtml(job.employer)}`,
    `📍 ${escapeHtml(formatPlaces(job.locations, job.is_remote))}`,
    ...(salary ? [`💷 ${salary}`] : []),
    ...(asks.length ? [`🎓 Asks for: ${escapeHtml(asks.join(", "))}`] : []),
    ...(why ? ["", why] : []),
    "",
    `👉 <a href="${escapeHtml(job.apply_url).replace(/"/g, "&quot;")}">Apply on the employer’s site</a>`,
  ].join("\n");
}

const shorten = (s: string) => (s.length <= QUOTE_LENGTH ? s : `${s.slice(0, QUOTE_LENGTH - 1).trimEnd()}…`);
