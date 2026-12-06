// Decides whether a job board belongs to a register employer (founder-approved rule, 2026-11-16):
// the board's name, normalised like register names, must fit exactly one live employer, where
// "fit" means the employer's name is that name or starts with it in whole words ("Monzo" →
// "monzo bank"). More than one fit → ambiguous, never a guess. UK jobs are checked separately.
import { normaliseName } from "@/lib/register/normalise";

type IndexedSponsor = { id: number; name: string; town: string };
export type SponsorIndex = Map<string, IndexedSponsor[]>; // first word (and trust key) → employers

export type MatchResult =
  | { result: "matched"; sponsorId: number }
  | { result: "ambiguous" | "no_match" | "no_name" };

// NHS trusts and health boards are spelled many ways ("Oxford University Hospitals NHS Trust" on the
// register, "…NHS Foundation Trust" on NHS Jobs), so they're also compared by the distinctive words
// in any order: "trust:oxford". Null for any other name, NHS bodies that aren't trusts included
// ("NHS Dorset"). Integrated care boards get their own key: they share names with trusts.
const TRUST = /\bhealth board\b|\bnhsft\b|\bnhs partnership\b|\bambulance service\b|\buniversity hospitals?\b|^(?=.*\b(?:nhs|national health service|foundation|hospitals?|health|healthcare|ambulance)\b).*\b(?:trusts?|ft)\b/;
const ICB = /\b(?:integrated care board|icb)\b/;
const COMMON = /\b(?:national health service|nhs|nhsft|ft|foundation|trusts?|hospitals?|university|teaching|local|services?|the|of|and)\b/g;
function trustKey(name: string): string | null {
  const kind = ICB.test(name) ? "icb" : TRUST.test(name) ? "trust" : null;
  const words = kind ? name.replace(ICB, " ").replace(COMMON, " ").replace(/\bhealthcare\b/g, "health").split(" ").filter(Boolean) : [];
  return words.length ? `${kind}:${words.sort().join(" ")}` : null;
}

// Live, non-agency employers only (the caller filters).
export function buildSponsorIndex(sponsors: { id: number; name_normalised: string; town?: string | null }[]): SponsorIndex {
  const index: SponsorIndex = new Map();
  for (const s of sponsors) {
    for (const key of [s.name_normalised.split(" ")[0], trustKey(s.name_normalised)]) {
      if (key) index.set(key, [...(index.get(key) ?? []), { id: s.id, name: s.name_normalised, town: normaliseName(s.town ?? "") }]);
    }
  }
  return index;
}

// Words boards add to their name that aren't part of the company's name.
const BOARD_SUFFIX = /\s+(careers|jobs|job board|hiring)$/;

// Names that surgeries, hospices and schools in different towns share ("Riverside Surgery", "St
// Joseph's Catholic Primary School"): for these, the register's town must be one of the board's
// places or, when the board gives none, in the name itself ("Royal Grammar School Guildford"; but
// "Brentwood School" is in Sale). Not academy trusts, which run schools in many towns.
const SHARED_NAME = /\b(?:surgery|practice|medical (?:centre|group)|health centre|hospice|school|academy)\b/;
const TRUST_NAME = /\btrust\b/;

export function matchBoard(boardName: string | null, index: SponsorIndex, places: string[] = []): MatchResult {
  const name = boardName ? normaliseName(boardName).replace(BOARD_SUFFIX, "") : "";
  if (!name.trim()) return { result: "no_name" };

  // Exact names and longer names count together: an exact name doesn't win, because e.g. the
  // register's "WISE" is a different organisation from "Wise Payments".
  const candidates = index.get(name.split(" ")[0]) ?? [];
  const named = candidates.filter((s) => s.name === name || s.name.startsWith(`${name} `));
  // NHS Jobs adds a short name or a number in brackets: "…Tyne and Wear (CNTW) NHS Foundation Trust".
  const trust = trustKey(normaliseName((boardName ?? "").replace(/\(.*?\)/g, " ")));
  const anywhere = named.length ? named : (index.get(trust ?? "") ?? []);
  const here = (places.length ? places : [name]).map((p) => ` ${normaliseName(p)} `);
  const shared = SHARED_NAME.test(name) && !TRUST_NAME.test(name);
  const fits = shared ? anywhere.filter((s) => s.town && here.some((p) => p.includes(` ${s.town} `))) : anywhere;

  if (fits.length === 1) return { result: "matched", sponsorId: fits[0].id };
  return { result: fits.length > 1 ? "ambiguous" : "no_match" };
}
