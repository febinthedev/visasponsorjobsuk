// Does the ad say the employer will (or won't) sponsor a visa? Read sentence by sentence.
// - offered: a sentence about sponsoring a visa, with no negation ("We do sponsor visas!");
// - denied: a negated sponsorship sentence ("We do not sponsor visas") or a requirement to already
//   have the right to work ("You must have the right to work in the UK"). Blueprint rule 3: a
//   denial anywhere wins over an offer;
// - none: "sponsor" in other senses (event sponsors, company-sponsored sports) or no mention.
import { placesIn } from "@/lib/uk/abroad";

export type Sponsorship = { result: "offered" | "denied" | "none"; evidence: string | null };

const VISA = /\b(visas?|work permits?|skilled worker|immigration|certificate of sponsorship)\b/i;
const NEGATED_SPONSOR = /\b(?:no|not|unable|cannot|can['’]?t|won['’]?t|don['’]?t|doesn['’]?t|aren['’]?t|isn['’]?t|without)\b[^.\n]{0,60}?\bsponsor/i;
// "...not able to sponsor visas for every role and every candidate": a caveat, not a refusal.
const CAVEAT = /\bevery (role|candidate)|\ball roles\b/i;
// An offer of a foreign visa ("a UAE residence visa sponsored by Anduril", "H-1B") isn't UK
// sponsorship (found 2026-11-30); an offer that also names the UK still counts.
const FOREIGN_VISA = /\b(h-?1b|green card|blue card|o-?1 visa)\b/i;
const foreignOffer = (s: string) => {
  const p = placesIn(s);
  return !p.uk && (p.abroad || FOREIGN_VISA.test(s));
};
const MUST_HAVE_RIGHT_TO_WORK = /\b(?:must|needs? to|required to|requires?|should)\b[^.\n]{0,60}?\bright to work\b/i;

const sentences = (text: string) =>
  text
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

export function readSponsorship(text: string): Sponsorship {
  let offered: string | null = null;
  for (const s of sentences(text)) {
    const aboutSponsoring = /\bsponsor/i.test(s) && (VISA.test(s) || /\bsponsorship\b/i.test(s));
    const negated = aboutSponsoring && NEGATED_SPONSOR.test(s) && !CAVEAT.test(s);
    if (negated || MUST_HAVE_RIGHT_TO_WORK.test(s)) return { result: "denied", evidence: s };
    if (!offered && aboutSponsoring && VISA.test(s) && !NEGATED_SPONSOR.test(s) && !foreignOffer(s)) offered = s;
  }
  return offered ? { result: "offered", evidence: offered } : { result: "none", evidence: null };
}
