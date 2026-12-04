// NHS Jobs, read from its public vacancy feed (one employer code = one board). Its employer terms
// (10.2 and 10.3, checked 2026-12-04) allow reuse with links back to the site.
// The feed cuts the ads short, so each ad is one more page. Only its key facts and what it says
// about sponsorship are kept (founder 2026-12-03). Ads we already have aren't downloaded again, so
// later edits to them aren't seen.
import { decodeEntities, htmlToText } from "./html";
import { getText } from "./http";
import type { BoardJob, BoardReader } from "./types";

const FEED = "https://www.jobs.nhs.uk/api/v1/search_xml?limit=100";
const MENTIONS = /sponsor|\bvisas?\b|work permit|right to work|immigration|skilled worker/i;
// The rest of the notice NHS Jobs adds to ads that welcome applicants who need sponsorship.
const NOTICE = /^Certificate of Sponsorship$|^For further information visit the UK Visas|^From 6 April 2017, skilled worker applicants/;

const squash = (s: string | undefined) => decodeEntities(s ?? "").replace(/\s+/g, " ").trim();

async function vacancies(query: string, fetchFn: typeof fetch): Promise<{ employer: string; job: BoardJob }[]> {
  const found: { employer: string; job: BoardJob }[] = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    const xml = (await getText(`${FEED}${query}&page=${page}`, fetchFn)) ?? "";
    const total = /<totalPages>(\d+)</.exec(xml)?.[1];
    if (!total) throw new Error("NHS Jobs feed not recognised");
    pages = Number(total);
    for (const [, v] of xml.matchAll(/<vacancyDetails>([\s\S]*?)<\/vacancyDetails>/g)) {
      const field = (name: string) => squash(new RegExp(`<${name}>([^<]*)<`).exec(v)?.[1]);
      const url = field("url");
      found.push({
        employer: field("employer"),
        job: {
          external_id: url.split("/").pop()!,
          title: field("title"),
          description_html: "",
          description_text: "",
          apply_url: url,
          // "Chertsey, KT16 9FG" → "Chertsey"
          locations: [...v.matchAll(/<location>([^<]*)</g)].map((m) => squash(m[1]).replace(/,? *[A-Z]{1,2}\d[A-Z\d]? *\d[A-Z]{2}$/i, "")),
          countries: ["United Kingdom"],
          remote: null,
          posted_at: new Date(`${field("postDate").slice(0, 23)}Z`),
        },
      });
    }
  }
  return found;
}

function keyFacts(ref: string, page: string): string {
  const main = /<main[\s\S]*<\/main>/.exec(page)?.[0] ?? "";
  const fact = (id: string) => squash(new RegExp(`id="${id}"[^>]*>([^<]*)<`).exec(main)?.[1]);
  const contract = fact("contract_type");
  if (!contract) throw new Error("NHS Jobs ad layout not recognised");
  const pay = fact("range_salary") || fact("fixed_salary") || fact("negotiable_salary");
  const patterns = squash(/id="working_pattern_heading"[\s\S]*?<p[^>]*>([^<]*)</.exec(main)?.[1]).split(/, */);
  const sentences = htmlToText(main).split(/\n+|(?<=[.!?])\s+/);
  const lines = [
    `Reference: ${ref}`, // keeps separate vacancies with the same facts apart
    [fact("payscheme-type"), fact("payscheme-band")].filter(Boolean).join(", "),
    pay && `Salary: ${pay}`,
    contract === "Permanent" ? contract : [`${contract} contract`, fact("contract_duration")].filter(Boolean).join(", "),
    ...patterns.map((p) => p && `${p} role`),
    ...sentences.filter((s) => MENTIONS.test(s) && !NOTICE.test(s)),
  ];
  return [...new Set(lines.filter(Boolean))].join("\n");
}

export const readNhsJobs: BoardReader = async (boardKey, fetchFn = fetch, opts = {}) => {
  const found = await vacancies(`&employerCode=${encodeURIComponent(boardKey)}&externalOnly=true`, fetchFn);
  const company_name = found[0]?.employer ?? null;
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

// Every employer with a vacancy on NHS Jobs, for discovery.
export async function nhsEmployerCodes(fetchFn: typeof fetch = fetch): Promise<Set<string>> {
  return new Set((await vacancies("", fetchFn)).map((v) => v.job.external_id.split("-")[0]));
}
