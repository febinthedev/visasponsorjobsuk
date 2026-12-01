// Job title → occupation code, using the ONS coding index loaded by the rules import.
// Titles are tidied in steps until one is in the index: drop brackets and anything after a
// separator ("Senior Software Engineer - Payments, UK" → "Senior Software Engineer"), drop a level
// ("II"), drop seniority words ("senior software engineer" → "software engineer"), then drop
// leading words ("female care assistant" → "care assistant"). A single word left at the end
// counts only if it names one job (ONE_WORD_JOBS).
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

// Modern titles the 2020 ONS index lacks, or splits with a manual trade ("data engineer" → IT or
// telecoms installer; "security engineer" → cyber or alarm installer). Each maps to the IT code
// ONS itself uses for the title or its "developer" wording. Founder decision 2026-11-29. Checked on
// the tidied title, before the index. Deliberately not here (the title alone isn't clear):
// product manager, engineering manager, account executive, associate, research engineer, data analyst.
const MODERN_TITLES: [RegExp, string][] = [
  [/^(front ?end|back ?end|full ?stack|platform|mobile|ios|android|web|ml|machine learning|ai|ai ml|applied ai|ai applied|forward deployed|growth|software development) (engineer|developer)$|^member of technical staff$|^(ai|ml|machine learning) research engineer$/, "2134"],
  [/^(devops|dev ops|site reliability) engineer$|^sre$/, "2139"],
  [/^(data|analytics) engineer$|^(data|cloud|solutions?|enterprise|systems?) architect$/, "2133"],
  [/^((product|platform|application|cloud|cyber|network|offensive|information|infrastructure) )?security (engineer|analyst|architect)$|^cyber ?security (engineer|analyst|consultant|architect)$/, "2135"],
  [/^(qa|test automation|automation test|software test) (engineer|analyst)$|^sdet$|^software (developer|engineer) in test$/, "2136"],
  [/^(software|ai|ml|machine learning|applied ai|data|software development) engineering manager$|^software development manager$/, "2132"],
];

// A single word names one job only for these (found in live titles 2026-12-01): "MSK Physiotherapist"
// is a physiotherapist, but "Client Partner" isn't a solicitor and "Financial Resource Management
// Specialist" isn't a sales executive. Any other single word is unclear (blueprint: no confident
// match), so a word missing from this list errs on the safe side.
const ONE_WORD_JOBS =
  /^(?:chef|cook|barista|bartender|waiter|waitress|steward|cashier|cleaner|butcher|receptionist|driver|welder|fitter|assembler|machinist|scaffolder|steelworker|electrician|physiotherapist|psychotherapist|sonographer|midwife|nurse|dietitian|paediatrician|oncologist|geophysicist|economist|statistician|accountant|paraplanner|underwriter|structurer|lawyer|solicitor|attorney|paralegal|copywriter|translator|buyer|valuer|animator|compositor|dba|teacher|surveyor)$/;

const SENIORITY_WORDS = /^(?:(?:senior|sr|junior|jr|lead|principal|staff|graduate|trainee|mid level|entry level)\s+)+/;

// "Manager, Software Engineering" → "software engineering manager": when the part before the comma
// is a single role word, it goes after what it's in. Otherwise the part before the comma is the title.
// Not for "Associate, Finance": an associate's job isn't clear from the title (founder 2026-11-29).
function roleFirst(title: string): string {
  const [head, spec] = title.split(",");
  const h = normTitle(head);
  const seniority = h.match(SENIORITY_WORDS)?.[0] ?? "";
  const role = h.slice(seniority.length);
  return spec && role && !role.includes(" ") && role !== "associate" ? `${seniority}${spec} ${role}` : head;
}

// The tidied title (three steps), then shorter versions with leading words dropped.
function candidates(title: string): { tidy: string[]; tails: string[] } {
  const noYear = title.replace(/^\W*(19|20)\d\d\b\W*/, ""); // "2027 – Internship, …"
  const main = noYear.replace(/\([^)]*\)|\[[^\]]*\]/g, " ").split(/\s[|–—-]\s|\s@\s|:|\s\/\s/)[0];
  const core = normTitle(roleFirst(main));
  const noLevel = core.replace(/\s+(?:i{1,3}|iv|[1-4]|c[1-9])$/, ""); // "II", "C2"
  const plain = noLevel.replace(SENIORITY_WORDS, "");
  // Then drop leading words one at a time: the job is the last words ("female care assistant").
  // Never past a word that changes the job: an assistant or deputy manager isn't a manager.
  const words = plain.split(" ");
  const stop = words.findIndex((w) => /^(assistant|deputy|associate|apprentice|trainee|vice|sub|under|co)$/.test(w));
  const droppable = stop < 0 ? words.length - 1 : stop;
  const tails = words.slice(1, droppable + 1).map((_, i) => words.slice(i + 1).join(" "));
  return { tidy: [core, noLevel, plain].filter(Boolean), tails };
}

export function matchOccupation(title: string, index: OccupationIndex): OccupationMatch {
  const { tidy, tails } = candidates(title);
  // The modern-title table only sees the tidied title, never a shortened one: "physical security
  // engineer" isn't a "security engineer".
  for (const t of tidy) {
    const code = MODERN_TITLES.find(([re]) => re.test(t))?.[1];
    const occupation = code && index.occupations.get(code);
    if (occupation) return { result: "matched", matched_title: t, occupation };
  }
  for (const t of new Set([...tidy, ...tails])) {
    const codes = index.titles.get(t);
    if (!codes) continue;
    if (!t.includes(" ") && !ONE_WORD_JOBS.test(t)) return { result: "unclear", matched_title: t, codes: [...codes].sort() };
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
