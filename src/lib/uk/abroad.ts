// Catches jobs that a hiring system lists in the UK but that are really based abroad, e.g.
// Anduril's "Flight Test Engineer UAE" listed as "Abu Dhabi; London", whose ad says "You will be
// based in Abu Dhabi" and "Right to work in the UAE" (found 2026-11-30, founder-approved fix).
//
// Only job-specific phrases count ("you will be based in", "this role is based in", "right to
// work in"): company descriptions ("400 people based in Latvia") don't. A job is abroad when those
// phrases name places abroad and never the UK. The hiring system's office (Greenhouse "offices")
// counts only with a second sign, because some employers list just their head office (Anthropic
// lists San Francisco on London roles).
import { FOREIGN_NAMES } from "./foreign";
import { LOOKALIKES, UK_PLACES } from "./location";
import { normPlace } from "./normalise";

// Major foreign cities that appear in ads; countries and US states are already in FOREIGN_NAMES.
// Any name that is also a UK place (Melbourne, Derbyshire; Toronto, County Durham) is left out.
const FOREIGN_CITIES = [
  "abu dhabi", "dubai", "riyadh", "jeddah", "doha", "manama", "muscat", "berlin", "munich", "hamburg", "frankfurt", "cologne",
  "paris", "lyon", "amsterdam", "rotterdam", "dublin", "cork", "madrid", "barcelona", "lisbon", "porto", "milan", "rome",
  "zurich", "geneva", "stockholm", "copenhagen", "oslo", "helsinki", "warsaw", "krakow", "prague", "vienna", "brussels",
  "new york", "new york city", "nyc", "san francisco", "los angeles", "chicago", "austin", "seattle", "denver", "atlanta",
  "miami", "palo alto", "mountain view", "santa clara", "san jose", "toronto", "montreal", "vancouver", "sydney", "melbourne",
  "auckland", "bangalore", "bengaluru", "mumbai", "delhi", "new delhi", "gurgaon", "gurugram", "hyderabad", "pune", "chennai",
  "tokyo", "shanghai", "beijing", "shenzhen", "tel aviv", "cape town", "johannesburg", "lagos", "nairobi", "cairo",
  "istanbul", "athens", "budapest", "bucharest", "kyiv", "tallinn", "riga", "vilnius", "sao paulo", "mexico city",
  "buenos aires", "bogota", "seoul", "manila", "jakarta", "kuala lumpur", "bangkok", "ho chi minh city", "hanoi",
];
const ABROAD = new Set([...FOREIGN_NAMES, ...FOREIGN_CITIES].filter((p) => p !== "us" && !UK_PLACES.has(p)));
const UK_WORDS = new Set(["uk", "united kingdom", "great britain", "britain", "england", "scotland", "wales", "northern ireland"]);

// Every run of 1–4 words in the phrase, normalised like place names.
function wordRuns(phrase: string): string[] {
  const words = normPlace(phrase).split(" ").filter(Boolean);
  const runs: string[] = [];
  for (let n = 1; n <= 4; n++) for (let i = 0; i + n <= words.length; i++) runs.push(words.slice(i, i + n).join(" "));
  return runs;
}
const isUkPlace = (g: string) => UK_PLACES.has(g) && !LOOKALIKES.has(g);

// Does the phrase name a place abroad, and does it name the UK?
export function placesIn(phrase: string): { abroad: boolean; uk: boolean } {
  const runs = wordRuns(phrase);
  const abroad = /\bU\.?S\.?A?\b/.test(phrase) || runs.some((g) => ABROAD.has(g)); // "US", "USA", "U.S." (not "us")
  const uk = runs.some((g) => UK_WORDS.has(g) || isUkPlace(g));
  return { abroad, uk };
}

// The UK towns and places a phrase names, e.g. "Barista | Ealing" → ["ealing"].
export const ukPlacesNamed = (phrase: string): string[] => [...new Set(wordRuns(phrase).filter(isUkPlace))].sort();

const BASED_FOR_THE_JOB =
  /\b(?:you(?:['’]ll| will| would|['’]d)? be|you are|role is|role will be|position is|position will be|job is|job will be|must be|should be|needs? to be)\s+(?:primarily\s+|fully\s+|permanently\s+|ideally\s+|currently\s+)?based\s+(?:in|at|out of|from)\s+([^.;:()\n]{2,60})/gi;
const RIGHT_TO_WORK = /\bright to work in\s+([^.;:()\n]{2,50})/gi;
// A move abroad that is part of the job: "Willingness to relocate to Abu Dhabi", "(relocation to
// Auckland, New Zealand)" in the title (founder-approved 2026-11-30). Reads the sentence up to the
// destination, so "ready to work from Barcelona, London, or Kyiv, or open to relocating to join us
// in Barcelona" (Preply) keeps the London option.
const RELOCATE = /([^.!?\n]*\breloca(?:te|ting|tion)\s+to\s+[^.;:()\n]{2,50})/gi;
const BASED_ANYWHERE =/\bbased\s+(?:in|at|out of)\s+([^.;:()\n]{2,60})/gi;

// The first matching phrase if the matches name only places abroad; null if any names the UK.
function abroadPhrase(text: string, patterns: RegExp[]): string | null {
  let evidence: string | null = null;
  for (const re of patterns) {
    for (const m of text.matchAll(re)) {
      const p = placesIn(m[1]);
      if (p.uk) return null;
      if (p.abroad) evidence ??= m[0].trim();
    }
  }
  return evidence;
}

// Why the job is really abroad (the ad's own words, or the office), or null if nothing says so.
export function jobPlacedAbroad(job: { title: string; description_text: string; offices?: string[] }): string | null {
  const fromAd = abroadPhrase(job.description_text, [BASED_FOR_THE_JOB, RIGHT_TO_WORK, RELOCATE]);
  if (fromAd) return fromAd;
  const fromTitle = abroadPhrase(job.title, [RELOCATE]);
  if (fromTitle) return fromTitle;

  const offices = job.offices ?? [];
  const officesAbroad = offices.length > 0 && offices.every((o) => { const p = placesIn(o); return p.abroad && !p.uk; });
  if (!officesAbroad) return null;
  const title = placesIn(job.title);
  const secondSign = (title.abroad && !title.uk) || abroadPhrase(job.description_text, [BASED_ANYWHERE]) !== null;
  return secondSign ? `Hiring system office: ${offices.join("; ")}` : null;
}
