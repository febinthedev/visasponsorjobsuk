// SmartRecruiters, read from employers' public careers pages (careers.smartrecruiters.com). Its
// API isn't used: that robots.txt bars readers like ours. Employers that SmartRecruiters' own
// robots.txt asks readers to skip are never opened (checked 2026-12-03).
// The careers pages list jobs without the ad, so each UK ad is one more page. Ads we already have
// aren't downloaded again, so later edits to them aren't seen.
import { decodeEntities, htmlToText, pageTitle } from "./html";
import { getText } from "./http";
import { listedSalary } from "./pay";
import type { BoardJob, BoardReader } from "./types";

const ROBOTS = "https://www.smartrecruiters.com/robots.txt";
const CAREERS = "https://careers.smartrecruiters.com";
const UK = /(^|, )United Kingdom$/;

type Listing = { id: string; url: string; title: string; place: string };

const text = (html: string | undefined) => decodeEntities((html ?? "").replace(/<[^>]+>/g, "")).trim();

// The jobs in a piece of a careers page. Some pages show each job's place, next to other details
// ("Full-time"); where they don't, jobs are grouped by place and it's the group's heading.
function listings(html: string, heading = ""): Listing[] {
  const links = html.matchAll(/<a href="(https:\/\/jobs\.smartrecruiters\.com\/[^/"]+\/(\d+)[^"?]*)[^>]*>\s*<h4[^>]*>([\s\S]*?)<\/h4>([\s\S]*?)<\/a>/g);
  return [...links].map(([, url, id, title, details]) => {
    const own = [...details.matchAll(/<(?:span|li)[^>]*>([^<]*)</g)].map((m) => text(m[1])).find((d) => UK.test(d));
    return { id, url, title: text(title), place: own ?? heading };
  });
}

// "Show more jobs": further pages until one is empty.
async function moreListings(path: string, query: string, heading: string, fetchFn: typeof fetch): Promise<Listing[]> {
  const found: Listing[] = [];
  for (let page = 1; ; page++) {
    const next = listings((await getText(`${CAREERS}${path}?${query}page=${page}`, fetchFn)) ?? "", heading);
    if (next.length === 0) return found;
    found.push(...next);
  }
}

// An unrecognised page is an error, which leaves the board's jobs open; "no jobs" would close them.
const unknownLayout = () => new Error("SmartRecruiters careers page layout not recognised");

async function groupListings(group: string, fetchFn: typeof fetch): Promise<Listing[]> {
  const heading = text(/<h3[^>]*>([\s\S]*?)<\/h3>/.exec(group)?.[1]);
  const found = listings(group, heading);
  if (found.length === 0) throw unknownLayout();
  const more = /data-value="([^"]*)" data-type="([^"]*)" data-more="([^"]*)"/.exec(group);
  if (!more || (more[2] === "location" && !UK.test(heading))) return found;
  return [...found, ...(await moreListings(more[3], `type=${more[2]}&value=${more[1]}&`, heading, fetchFn))];
}

// Every job on the careers page, in groups or as one plain list.
async function allListings(page: string, fetchFn: typeof fetch): Promise<Listing[]> {
  const plain = /<ul data-page="0" data-more="([^"]*)"[^>]*js-openings-load/.exec(page);
  if (plain) return [...listings(page), ...(await moreListings(plain[1], "", "", fetchFn))];

  const paging = /data-groups-pages="(\d+)"[^>]*data-more="([^"]*)"/.exec(page);
  if (!paging) return [];
  const pages = [page];
  for (let p = 1; p < Number(paging[1]); p++) pages.push((await getText(`${CAREERS}${paging[2]}?page=${p}`, fetchFn)) ?? "");
  const found: Listing[] = [];
  for (const html of pages) {
    for (const group of html.split("<section data-qty=").slice(1)) found.push(...(await groupListings(group, fetchFn)));
  }
  return found;
}

const summaryJob = (l: Listing): BoardJob => ({
  external_id: l.id,
  title: l.title,
  description_html: "",
  description_text: "",
  apply_url: l.url,
  locations: [l.place],
  countries: ["United Kingdom"],
  remote: null,
  posted_at: null,
});

function fullJob(l: Listing, page: string): BoardJob {
  const prop = (name: string) => new RegExp(`itemprop="${name}" content="([^"]*)"`).exec(page)?.[1];
  const type = /itemprop="employmentType">([^<]*)</.exec(page)?.[1];
  const sections = [...page.matchAll(/<section class="job-section" id="[^"]*">([\s\S]*?)<\/section>/g)].map((m) => m[1]);
  const html = [...(type ? [`<p>Job type: ${type}</p>`] : []), ...sections].join("\n");
  const posted = prop("datePosted");
  return {
    ...summaryJob(l),
    description_html: html,
    description_text: htmlToText(html),
    remote: /workplaceType="remote"/i.test(page),
    posted_at: posted ? new Date(posted) : null,
    listed_salary: listedSalary({ min: Number(prop("minValue")), max: Number(prop("maxValue")), currency: prop("currency"), period: prop("unitText") }),
  };
}

export const readSmartRecruiters: BoardReader = async (boardKey, fetchFn = fetch, opts = {}) => {
  const robots = (await getText(ROBOTS, fetchFn)) ?? "";
  if (robots.toLowerCase().split(/\s+/).includes(`/${boardKey.toLowerCase()}/*`)) return null;

  const page = await getText(`${CAREERS}/${encodeURIComponent(boardKey)}`, fetchFn);
  // Unknown names lead to a general search page, and some employers to their own site.
  const company_name = /^Careers at (.+)$/.exec((page && pageTitle(page)) ?? "")?.[1] ?? null;
  if (!page || !company_name) return null;

  const all = await allListings(page, fetchFn);
  if (all.length === 0 && !page.includes("st-noOpeningsFound")) throw unknownLayout();
  const uk = new Map(all.filter((l) => UK.test(l.place)).map((l) => [l.id, l]));
  if (opts.summary) return { company_name, jobs: [...uk.values()].map(summaryJob) };

  const stored = (await opts.stored?.()) ?? new Map<string, BoardJob>();
  const jobs: BoardJob[] = [];
  for (const l of uk.values()) {
    const known = stored.get(l.id);
    const ad = known ? null : await getText(l.url, fetchFn);
    if (known) jobs.push(known);
    else if (ad) jobs.push(fullJob(l, ad));
  }
  return { company_name, jobs };
};
