// Recruitee careers-site API (https://docs.recruitee.com/reference/offers): one request returns every
// job published on a company's careers site, with its places, hours and any listed salary.
// Terms read 2026-12-05: they bind only the employer, and public careers content isn't confidential.
import { htmlToText } from "./html";
import { getJson, tooLongForWebAddress } from "./http";
import { listedSalary } from "./pay";
import type { BoardJob, BoardReader } from "./types";

type Place = { city?: string | null; state?: string | null; country?: string | null; country_code?: string | null };
type RecruiteeOffer = {
  id: number;
  title: string;
  company_name?: string | null;
  careers_url: string;
  description?: string | null;
  requirements?: string | null;
  locations?: Place[];
  remote?: boolean;
  hybrid?: boolean;
  on_site?: boolean;
  published_at?: string | null; // "2026-12-04 13:48:10 UTC"
  salary?: { min?: string | null; max?: string | null; currency?: string | null; period?: string | null } | null;
};

function toJob(o: RecruiteeOffer): BoardJob {
  const html = [o.description, o.requirements].filter(Boolean).join("\n");
  const places = o.locations ?? [];
  return {
    external_id: String(o.id),
    title: o.title.trim(),
    description_html: html,
    description_text: htmlToText(html),
    apply_url: o.careers_url,
    locations: places.map((p) => [p.city, p.state, p.country].map((s) => s?.trim()).filter(Boolean).join(", ")).filter(Boolean),
    countries: places.map((p) => p.country_code?.trim() || p.country?.trim() || "").filter(Boolean),
    remote: o.remote ? true : o.hybrid || o.on_site ? false : null,
    posted_at: o.published_at ? new Date(o.published_at.replace(" UTC", "Z").replace(" ", "T")) : null,
    listed_salary: o.salary ? listedSalary({ ...o.salary, min: Number(o.salary.min), max: Number(o.salary.max) }) : null,
  };
}

// Recruitee's other ways of saying there's no careers site to read, turned into the usual 404 (seen
// 2026-12-06): 403 "Public API disabled" (the employer has switched its public feed off), and a
// redirect to one of Recruitee's own web pages (blog.recruitee.com → recruitee.com/blog).
const noSiteAs404 =
  (fetchFn: typeof fetch): typeof fetch =>
  async (input, init) => {
    const res = await fetchFn(input, init);
    const disabled = res.status === 403 && (await res.clone().text()).includes("Public API disabled");
    const webPage = res.redirected && !res.headers.get("content-type")?.includes("json");
    return disabled || webPage ? new Response(null, { status: 404 }) : res;
  };

export const readRecruitee: BoardReader = async (boardKey, fetchFn = fetch) => {
  if (tooLongForWebAddress(boardKey)) return null;
  const data = await getJson<{ offers?: RecruiteeOffer[] }>(`https://${encodeURIComponent(boardKey)}.recruitee.com/api/offers/`, noSiteAs404(fetchFn));
  if (!data) return null;
  const offers = data.offers ?? [];
  return { company_name: offers[0]?.company_name?.trim() || null, jobs: offers.map(toJob) };
};
