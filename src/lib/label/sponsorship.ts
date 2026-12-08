// Does the ad say the employer will (or won't) sponsor a visa? Each sentence is sorted into:
// - refusal: a negated sponsorship sentence ("We do not sponsor visas", "visa sponsorship is not
//   available") or a requirement to already be allowed to work ("You must have the right to work in
//   the UK", "Have a UK work permit"). Blueprint rule 3: a refusal anywhere wins over an offer;
// - offer: a sentence about sponsoring a UK visa ("We do sponsor visas!", "can provide visa support");
// - neither: "sponsor" in other senses (event sponsors, company-sponsored sports), the duties of a
//   People team ("Own visa sponsorship, renewals"), or no mention.
// Checked against every ad read in the 2026-12-01 audits (sponsorship.checkset.json).
import { placesIn } from "@/lib/uk/abroad";

export type Sponsorship = {
  result: "offered" | "denied" | "none";
  evidence: string | null;
  reason?: "nhs_notice" | "nhs_low_band" | "ai_offered" | "ai_not_offered" | "ai_unclear" | "ai_failed" | "awaiting_check";
};

const VISA = /\b(visas?|work permits?|skilled worker|immigration|certificate of sponsorship)\b/i;
const NEGATION = String.raw`\b(?:no|not|isnot|unable|cannot|can['’]?t|won['’]?t|don['’]?t|doesn['’]?t|aren['’]?t|isn['’]?t|without)\b`;
// "We do not sponsor visas", and further away: "is not currently hiring individuals for this
// position who now or in the future require sponsorship" (Lincoln International).
const NEGATED_BEFORE = new RegExp(`${NEGATION}[^.\\n]{0,60}?\\bsponsor|${NEGATION}[^.\\n]{0,100}?\\b(?:require|need)\\w*\\s+(?:\\w+\\s+){0,2}sponsorship`, "i");
// "Visa sponsorship is not available", "will not be provided", and with a missing space "isnot".
// Stops at a bracket: "We can sponsor visas for the UK (not Spain)" is an offer (Monzo).
const NEGATED_AFTER = /\bsponsor\w*\b[^.\n(]{0,50}?\b(?:(?:is|are|will|would|can|could|does|do)\s*not\b|isn['’]t|aren['’]t|won['’]t|cannot|can['’]t|unavailable|ineligible|will cease)/i;
// "We cannot sponsor this role" (Ekimetrics) is about visas without saying so.
const SPONSOR_ROLE = /\bsponsor (?:this|the) (?:role|position|post|vacancy)\b/i;
// "...not able to sponsor visas for every role and every candidate": a caveat, not a refusal.
const CAVEAT = /\bevery (role|candidate)|\ball roles\b/i;
// Must already be allowed to work. Not the routine check every employer makes ("you will be asked
// to produce your right to work documents", "required to complete Right to Work checks").
const RIGHT_TO_WORK = String.raw`\b(?:existing )?right to work\b(?!\s+(?:documents?|checks?|checklist))`;
const MUST_HAVE = new RegExp(
  [
    `\\b(?:must|needs? to|required to|requires?|should|having|hold|possess)\\b[^.\\n]{0,60}?${RIGHT_TO_WORK}`,
    String.raw`\bexisting right to work\b`,
    // "However, we do require you to have a UK work permit", "- Have a UK working visa". Not "even if
    // you already have a work permit for another role".
    String.raw`\b(?:must|need|needs|require|required|requires|have|having|hold)\b[^.\n]{0,40}?\bwork(?:ing)? (?:permit|visa)\b(?! for another)`,
    // A bullet that is only the permit: "- UK, US or EU work permit" (FirstMind).
    String.raw`^[^a-z]*(?:(?:UK|EU|US)\b[\s,]*(?:or\s+)?)+work(?:ing)? permit\b[^a-z]*$`,
    // "only able to accept applications from those... who have sponsorship to live and work in the UK".
    String.raw`\b(?:have|hold) (?:\w+ ){0,2}sponsorship to (?:live|work)\b`,
    // "unable to accept applications from candidates on... Skilled worker VISA's" (Frasers Group).
    `${NEGATION}[^.\\n]{0,20}?\\baccept\\b[^.\\n]{0,100}?\\bvisa`,
  ].join("|"),
  "i",
);
// "ControlAI can provide visa assistance", "Neo4j can provide visa support".
const VISA_HELP = /\b(?:provide|offer|give)s?\s+(?:\w+\s+)?(?:visa|immigration)\s+(?:support|assistance|help)\b/i;
const NEGATED_HELP = new RegExp(`${NEGATION}[^.\\n]{0,40}?${VISA_HELP.source}`, "i");
// The work of a People team, not an offer: "Own visa sponsorship, renewals", "visa sponsorship
// administration", "Familiarity with... visa sponsorship", "Experience supporting UK visa and
// sponsorship processes". And "should discuss this with the hiring manager" leaves it open, as does a
// pointer to "Further information on Skilled Worker sponsorship" (founder 2026-12-01), "only available
// for certain roles", and instructions to applicants ("should review...", "you must declare it").
const NOT_AN_OFFER =
  /^\W*(?:own|manage|oversee|handle|run|provide|support)\s(?!\w+:)|\b(?:coordinat\w+|administration|casework|familiarity|renewals|discuss|experience (?:with|in|of|supporting|managing|handling)|(?:further|more) information|only available for certain|should review|you must declare)\b/i;
// An offer of a foreign visa ("a UAE residence visa sponsored by Anduril", "H-1B") isn't UK
// sponsorship (found 2026-11-30); an offer that also names the UK still counts.
const FOREIGN_VISA = /\b(h-?1b|green card|blue card|o-?1 visa)\b/i;
const foreignOffer = (s: string) => {
  const p = placesIn(s);
  return !p.uk && (p.abroad || FOREIGN_VISA.test(s));
};

export const sentences = (text: string) =>
  text
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

function kindOf(s: string): "refusal" | "offer" | null {
  // "GMC sponsorship" is about registering as a doctor, not a visa.
  const aboutSponsoring = /(?<!\bGMC )\bsponsor/i.test(s) && (VISA.test(s) || /\bsponsorship\b/i.test(s) || SPONSOR_ROLE.test(s));
  const negated = NEGATED_BEFORE.test(s) || NEGATED_AFTER.test(s);
  if ((aboutSponsoring && negated && !CAVEAT.test(s)) || NEGATED_HELP.test(s) || MUST_HAVE.test(s)) return "refusal";
  if (NOT_AN_OFFER.test(s) || foreignOffer(s)) return null;
  if (aboutSponsoring && VISA.test(s) && !negated) return "offer";
  if (VISA_HELP.test(s)) return "offer";
  return null;
}

export function readSponsorship(text: string): Sponsorship {
  const offers: string[] = [];
  for (const s of sentences(text)) {
    const kind = kindOf(s);
    if (kind === "refusal") return { result: "denied", evidence: s };
    if (kind === "offer") offers.push(s);
  }
  // Quote an answer rather than a question ("Can you sponsor visas?") when the ad has both.
  const evidence = offers.find((s) => !s.endsWith("?")) ?? offers[0];
  return evidence ? { result: "offered", evidence } : { result: "none", evidence: null };
}
