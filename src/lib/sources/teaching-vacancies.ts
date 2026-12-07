// Teaching Vacancies (Department for Education), read from its public jobs feed: one school, trust
// or college (the feed's organisation identifier) = one board. Its terms (read 2026-12-06) let API
// users reuse listings under the Open Government Licence, provided they never charge a fee or
// commission for contacting, interviewing or hiring a respondent, or charge users to click a link
// to the site: school jobs must stay free.
// The feed lacks the school's answer on visa sponsorship, so each new ad is one more page, of which
// only the key facts are kept (founder 2026-12-03); never the school's contact details.
import { decodeEntities, htmlToText } from "./html";
import { getJson, getText } from "./http";
import type { BoardJob, BoardReader } from "./types";

const FEED = "https://teaching-vacancies.service.gov.uk/api/v1/jobs.json";
const MENTIONS = /sponsor|\bvisas?\b|work permit|right to work|immigration|skilled worker/i;
// The school's own words end at this heading. What follows is the same on every ad: the checks the
// site lists ("right to work"), and so on. "Further information about the job" before it also carries
// the site's standard text ("…must be eligible to work in the UK") and the visa answer again.
const SITE_TEXT = /<h2[^>]*>\s*Commitment to safeguarding/;
// The rows of the ad's summary kept as key facts: "Visa sponsorship", "Contract type", "Pay scale",
// "Full time equivalent salary"…
const FACT = /^(?:job role|visa sponsorship|working pattern|contract type)$|salary|\bpay\b/i;

type Posting = {
  title: string;
  datePosted: string | null;
  url: string;
  jobLocation?: { address?: { addressLocality?: string | null } } | null;
  hiringOrganization: { name: string; identifier: string | null };
};
type Vacancy = { org: string; name: string; job: BoardJob };

async function readFeed(fetchFn: typeof fetch): Promise<Vacancy[]> {
  const found: Vacancy[] = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    const feed = await getJson<{ data?: Posting[]; meta?: { totalPages?: number } }>(`${FEED}?page=${page}`, fetchFn);
    if (!feed?.data || !feed.meta?.totalPages) throw new Error("Teaching Vacancies feed not recognised");
    pages = feed.meta.totalPages;
    // Councils posting as "Reading local authority" come with no identifier, so no board name (2026-12-07).
    for (const p of feed.data.filter((d) => d.hiringOrganization.identifier)) {
      const town = p.jobLocation?.address?.addressLocality?.trim();
      found.push({
        org: p.hiringOrganization.identifier!,
        name: p.hiringOrganization.name.trim(),
        job: {
          external_id: p.url.split("/").pop()!,
          title: p.title.trim(),
          description_html: "",
          description_text: "",
          apply_url: p.url,
          locations: town ? [town] : [],
          countries: ["United Kingdom"],
          remote: null,
          posted_at: p.datePosted ? new Date(p.datePosted) : null,
        },
      });
    }
  }
  return found;
}

// The feed holds every school's jobs, so one run reads it once (kept 30 minutes), not once per school.
const FEED_KEPT_MS = 30 * 60_000;
const feeds = new WeakMap<typeof fetch, { at: number; vacancies: Promise<Vacancy[]> }>();
function feed(fetchFn: typeof fetch): Promise<Vacancy[]> {
  const kept = feeds.get(fetchFn);
  if (kept && Date.now() - kept.at < FEED_KEPT_MS) return kept.vacancies;
  const vacancies = readFeed(fetchFn);
  feeds.set(fetchFn, { at: Date.now(), vacancies });
  vacancies.catch(() => feeds.delete(fetchFn)); // a failed read is tried again next time
  return vacancies;
}

const squash = (s: string) => decodeEntities(s.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

function keyFacts(ref: string, page: string): string {
  const main = /<main[\s\S]*<\/main>/.exec(page)?.[0] ?? "";
  const rows = [...main.matchAll(/<dt class="govuk-summary-list__key">([\s\S]*?)<\/dt>\s*<dd class="govuk-summary-list__value">([\s\S]*?)<\/dd>/g)].map(([, k, v]) => [squash(k), squash(v)]);
  const facts = rows.filter(([k]) => FACT.test(k));
  if (!facts.some(([k]) => k === "Contract type")) throw new Error("Teaching Vacancies ad layout not recognised");
  const visa = facts.find(([k]) => k === "Visa sponsorship")?.[1];
  // The school's own words, without the summary rows (kept above) or a repeat of the visa answer.
  const own = main.split(SITE_TEXT)[0].replace(/<dl[\s\S]*?<\/dl>/g, "");
  const sentences = htmlToText(own).split(/\n+|(?<=[.!?])\s+/).filter((s) => MENTIONS.test(s) && s.replace(/\.$/, "") !== visa);
  const lines = [`Reference: ${ref}`, ...facts.map(([k, v]) => `${k}: ${v}`), ...sentences];
  return [...new Set(lines.map((l) => l.trim()).filter(Boolean))].join("\n");
}

export const readTeachingVacancies: BoardReader = async (boardKey, fetchFn = fetch, opts = {}) => {
  const found = (await feed(fetchFn)).filter((v) => v.org === boardKey);
  const company_name = found[0]?.name ?? null;
  if (opts.summary) return { company_name, jobs: found.map((f) => f.job) };

  const stored = (await opts.stored?.()) ?? new Map<string, BoardJob>();
  const jobs: BoardJob[] = [];
  for (const { job } of found) {
    const known = stored.get(job.external_id);
    const ad = known ? null : await getText(job.apply_url, fetchFn);
    if (known) jobs.push(known);
    else if (ad) jobs.push({ ...job, description_text: keyFacts(job.external_id, ad) });
  }
  return { company_name, jobs };
};

// Every school, trust or college with a job on Teaching Vacancies, for discovery.
export async function teachingVacancyOrganisations(fetchFn: typeof fetch = fetch): Promise<Set<string>> {
  return new Set((await feed(fetchFn)).map((v) => v.org));
}
