// Job title → occupation code, using the ONS coding index loaded by the rules import.
// Titles are tidied in steps until one is in the index: drop brackets and anything after a
// separator ("Senior Software Engineer - Payments, UK" → "Senior Software Engineer"), drop a level
// ("II"), drop seniority words ("senior software engineer" → "software engineer"), then drop
// leading words ("female care assistant" → "care assistant").
//
// Confidence (blueprint: no confident match → can't be Likely eligible):
// - one code → that code;
// - several codes, all eligible with going rates → the one with the highest going rate, so the
//   salary check is never easier than the strictest reading of the title;
// - several codes, all ineligible → clearly not eligible;
// - otherwise (eligible and ineligible codes mixed) → unclear.
import { normTitle } from "@/lib/rules/ons";

export type OccupationInfo = { soc_code: string; is_eligible: boolean; going_rate: number | null; new_entrant_going_rate: number | null };
export type OccupationIndex = { titles: Map<string, string[]>; occupations: Map<string, OccupationInfo> };
export type OccupationMatch =
  | { result: "matched"; matched_title: string; occupation: OccupationInfo }
  | { result: "unclear"; matched_title: string; codes: string[] }
  | { result: "not_found" };

export function buildOccupationIndex(occupations: OccupationInfo[], titles: { title_normalised: string; soc_code: string }[]): OccupationIndex {
  const byTitle = new Map<string, string[]>();
  for (const t of titles) {
    const codes = byTitle.get(t.title_normalised) ?? [];
    if (!codes.includes(t.soc_code)) codes.push(t.soc_code);
    byTitle.set(t.title_normalised, codes);
  }
  return { titles: byTitle, occupations: new Map(occupations.map((o) => [o.soc_code, o])) };
}

const SENIORITY_WORDS = /^(?:(?:senior|sr|junior|jr|lead|principal|staff|graduate|trainee|mid level|entry level)\s+)+/;

function candidates(title: string): string[] {
  const core = normTitle(title.replace(/\([^)]*\)|\[[^\]]*\]/g, " ").split(/\s[|–—-]\s|,|\s@\s|:|\s\/\s/)[0]);
  const noLevel = core.replace(/\s+(?:i{1,3}|iv|[1-4])$/, "");
  const plain = noLevel.replace(SENIORITY_WORDS, "");
  // Then drop leading words one at a time: the job is the last words ("female care assistant").
  // Never past a word that changes the job: an assistant or deputy manager isn't a manager.
  const words = plain.split(" ");
  const stop = words.findIndex((w) => /^(assistant|deputy|associate|apprentice|trainee|vice|sub|under|co)$/.test(w));
  const droppable = stop < 0 ? words.length - 1 : stop;
  const tails = words.slice(1, droppable + 1).map((_, i) => words.slice(i + 1).join(" "));
  return [...new Set([core, noLevel, plain, ...tails])].filter(Boolean);
}

export function matchOccupation(title: string, index: OccupationIndex): OccupationMatch {
  for (const t of candidates(title)) {
    const codes = index.titles.get(t);
    if (!codes) continue;
    const occs = codes.map((c) => index.occupations.get(c)).filter((o): o is OccupationInfo => !!o);
    if (occs.length === 0) continue;
    if (occs.length === 1 || occs.every((o) => !o.is_eligible)) return { result: "matched", matched_title: t, occupation: occs[0] };
    if (occs.every((o) => o.is_eligible && o.going_rate !== null)) {
      const strictest = occs.reduce((a, b) => (b.going_rate! > a.going_rate! ? b : a));
      return { result: "matched", matched_title: t, occupation: strictest };
    }
    return { result: "unclear", matched_title: t, codes: [...codes].sort() };
  }
  return { result: "not_found" };
}
