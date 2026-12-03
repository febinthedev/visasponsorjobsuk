// Pure side of job collection: turn a board's jobs into UK-only rows, and work out what changed
// since the last read (new, edited, unchanged, gone).
import { createHash } from "node:crypto";
import type { BoardJob } from "@/lib/sources/types";
import { jobPlacedAbroad, ukPlacesNamed } from "@/lib/uk/abroad";
import { ukCheck } from "@/lib/uk/location";

export type JobRow = {
  external_id: string;
  title: string;
  description_html: string;
  description_text: string;
  apply_url: string;
  locations: string[]; // UK places only
  is_remote: boolean;
  posted_at: Date | null;
  listed_salary: string | null; // pay the hiring system stores apart from the ad
  content_hash: string; // fingerprint of the fields above, to spot edits
};

export type ExistingJob = { id: number; external_id: string; content_hash: string; closed_at: Date | null };

export type BoardPlan = {
  insert: JobRow[];
  update: (JobRow & { id: number })[]; // edited ads: stored again and re-labelled
  seenIds: number[]; // unchanged ads still on the board (closed ones reopen)
  closeIds: number[]; // live ads no longer on the board
};

// Not listed at all (blueprint rule 1): ads with no title or apply link, unpaid volunteer roles
// ("Conference Volunteer"; "Volunteering Coordinator" is a job; founder 2026-11-28), and
// placeholders that aren't a real vacancy ("General Application", "Talent Pool", test posts;
// founder 2026-11-29).
const PLACEHOLDER =
  /\b(general|open|speculative) applications?\b|\btalent (pool|community|network|pipeline)\b|\bexpression of interest\b|\bregister your interest\b|\bfuture opportunities\b|^\W*test job\b|^\W*(test(ing job test)?|we'?re hiring|join our team)\W*$/i;
const isExcluded = (j: BoardJob) => !j.title.trim() || !j.apply_url.trim() || /\bvolunteers?\b/i.test(j.title) || PLACEHOLDER.test(j.title);

export function ukJobRows(jobs: BoardJob[]): { rows: JobRow[]; dropped: number; excluded: number } {
  const rows: JobRow[] = [];
  const ids = new Set<string>();
  let dropped = 0; // not in the UK
  let excluded = 0; // not listed at all, or an exact duplicate
  for (const j of jobs) {
    if (ids.has(j.external_id)) continue;
    if (isExcluded(j)) {
      excluded++;
      continue;
    }
    const uk = ukCheck(j);
    // Listed in the UK but the ad (or the office, with a second sign) places it abroad.
    if (!uk.uk || jobPlacedAbroad(j)) {
      dropped++;
      continue;
    }
    ids.add(j.external_id);
    const row = {
      external_id: j.external_id,
      title: j.title,
      description_html: j.description_html,
      description_text: j.description_text,
      apply_url: j.apply_url,
      locations: uk.ukLocations,
      is_remote: j.remote === true,
      posted_at: j.posted_at,
      listed_salary: j.listed_salary ?? null,
    };
    const content_hash = createHash("sha256")
      // A listed salary joins the fingerprint only when there is one, so other jobs keep theirs.
      .update(JSON.stringify([row.title, row.description_html, row.apply_url, row.locations, row.is_remote, row.posted_at, ...(row.listed_salary ? [row.listed_salary] : [])]))
      .digest("hex");
    rows.push({ ...row, content_hash });
  }

  // The same ad posted more than once for the same places (Anduril's three identical "London"
  // copies) is stored once, keeping the lowest ID so the choice never flips between reads. One role
  // recruited in several towns stays as separate jobs: each place has its own apply link.
  const keep = new Map<string, JobRow>();
  for (const r of rows) {
    const key = JSON.stringify([r.title.trim().toLowerCase(), r.description_text, [...r.locations].sort()]);
    const kept = keep.get(key);
    if (!kept || lowerId(r.external_id, kept.external_id)) keep.set(key, r);
  }
  const kept = new Set(keep.values());
  const exact = rows.filter((r) => kept.has(r));
  const unique = withoutRepostedTitles(exact);
  return { rows: unique, dropped, excluded: excluded + rows.length - unique.length };
}

// One ad reposted under many titles (Private Equity Insights posted one ad as "Head of Investor
// Relations", "Head of Investor Engagement" and 493 more; founder 2026-11-30) is shown once,
// keeping the lowest ID. Up to 3 different roles may share one ad (seen live: "Data Analyst" and
// "Fraud Analyst"), so only 4 or more copies count. Ads stay apart when their places differ, or
// their titles name different UK places or shops ("Care Assistant - Dover", "Barista | Marble
// Arch": the part after " | "), and ads too short to tell apart (no description) never count.
const REPOSTS = 4;
const MIN_AD_LENGTH = 300;
const afterBar = (title: string) => (title.includes(" | ") ? title.slice(title.lastIndexOf(" | ") + 3).trim().toLowerCase() : "");
function withoutRepostedTitles(rows: JobRow[]): JobRow[] {
  const groups = new Map<string, JobRow[]>();
  for (const r of rows) {
    if (r.description_text.trim().length < MIN_AD_LENGTH) continue;
    const key = JSON.stringify([r.description_text, [...r.locations].sort(), ukPlacesNamed(r.title), afterBar(r.title)]);
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  const hidden = new Set<JobRow>();
  for (const g of groups.values()) {
    if (g.length < REPOSTS) continue;
    const first = g.reduce((a, b) => (lowerId(b.external_id, a.external_id) ? b : a));
    for (const r of g) if (r !== first) hidden.add(r);
  }
  return rows.filter((r) => !hidden.has(r));
}

// Numeric IDs compare as numbers ("9" < "10"), anything else as text.
const lowerId = (a: string, b: string) => (/^\d+$/.test(a) && /^\d+$/.test(b) ? BigInt(a) < BigInt(b) : a < b);

export function planBoard(existing: ExistingJob[], rows: JobRow[]): BoardPlan {
  const byExternal = new Map(existing.map((e) => [e.external_id, e]));
  const onBoard = new Set(rows.map((r) => r.external_id));
  const plan: BoardPlan = { insert: [], update: [], seenIds: [], closeIds: [] };
  for (const r of rows) {
    const e = byExternal.get(r.external_id);
    if (!e) plan.insert.push(r);
    else if (e.content_hash !== r.content_hash) plan.update.push({ ...r, id: e.id });
    else plan.seenIds.push(e.id);
  }
  for (const e of existing) if (!e.closed_at && !onBoard.has(e.external_id)) plan.closeIds.push(e.id);
  return plan;
}
