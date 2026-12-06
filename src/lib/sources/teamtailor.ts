// Teamtailor careers-site RSS feed ("RSS feed – how to guide", support.teamtailor.com): every job on
// a company's careers site, 100 a page, with the full ad, places and remote status. The feed's
// title is the company name. Terms read 2026-12-05: they bind only the employer, whose content it is.
import { decodeEntities, htmlToText } from "./html";
import { getText, tooLongForWebAddress } from "./http";
import type { BoardJob, BoardReader } from "./types";

const PER_PAGE = 100;

// The text of the first <name>…</name>, decoded; "" if missing or empty (<tt:zip/>).
const field = (xml: string, name: string) => decodeEntities(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(xml)?.[1] ?? "").trim();

// remoteStatus: "fully", "hybrid", "onsite" or "none" (not said).
const REMOTE: Record<string, boolean> = { fully: true, hybrid: false, onsite: false };

function toJob(item: string): BoardJob {
  const html = field(item, "description");
  const places = [...item.matchAll(/<tt:location>([\s\S]*?)<\/tt:location>/g)].map(([, p]) => ({ city: field(p, "tt:city"), country: field(p, "tt:country") }));
  const date = field(item, "pubDate");
  return {
    external_id: field(item, "guid"),
    title: field(item, "title"),
    description_html: html,
    description_text: htmlToText(html),
    apply_url: field(item, "link"),
    locations: places.map((p) => [p.city, p.country].filter(Boolean).join(", ")).filter(Boolean),
    countries: places.map((p) => p.country).filter(Boolean),
    remote: REMOTE[field(item, "remoteStatus")] ?? null,
    posted_at: date ? new Date(date) : null,
  };
}

export const readTeamtailor: BoardReader = async (boardKey, fetchFn = fetch) => {
  if (tooLongForWebAddress(boardKey)) return null;
  const jobs: BoardJob[] = [];
  let company: string | null = null;
  for (let offset = 0; ; offset += PER_PAGE) {
    const xml = await getText(`https://${encodeURIComponent(boardKey)}.teamtailor.com/jobs.rss?per_page=${PER_PAGE}&offset=${offset}`, fetchFn);
    if (xml === null) return offset === 0 ? null : { company_name: company, jobs };
    if (offset === 0) company = field(xml.split("<item>")[0], "title") || null;
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, item]) => toJob(item));
    jobs.push(...items);
    if (items.length < PER_PAGE) return { company_name: company, jobs };
  }
};
