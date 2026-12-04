// NHS Jobs ads: their category, and whether they offer sponsorship.
// Sponsorship rules (founder, 2026-12-03):
// - Agenda for Change Bands 2 to 4: never.
// - Any refusal: no, as for other ads.
// - The employer's own words on sponsorship count only when they're a clear yes. Unclear or unseen
//   wording is no offer.
// - No words of its own: NHS Jobs' notice that applicants who need sponsorship are welcome is an offer.
import { readCategory } from "./category";
import { readSponsorship, sentences, type Sponsorship } from "./sponsorship";

const LOW_BAND = /\bband [2-4]\b/i;
const NOTICE = /^Applications from job seekers who require current Skilled worker sponsorship/;
const OWN_WORDS = /sponsor|\bvisas?\b|work permit|immigration|skilled worker/i;
const CLEAR_YES = new RegExp(
  [
    String.raw`\b(?:can|able to|happy to|will|do) (?:offer|provide)\b.{0,40}\bsponsorship`,
    String.raw`\bwelcome\b.{0,60}\b(?:require|need)\b.{0,40}\bsponsorship`,
    String.raw`\b(?:is eligible|meets the criteria) for\b.{0,40}\bsponsorship`,
    String.raw`\bsponsorship (?:is )?available\b`,
  ].join("|"),
  "i",
);
const UNSURE = /\b(?:may|might|could|if|unless|only|not|limited|unlikely|certain|some)\b/i;

export function readNhsSponsorship(title: string, text: string): Sponsorship {
  const band = LOW_BAND.exec(`${title}\n${text}`);
  if (band) return { result: "denied", evidence: band[0], reason: "nhs_low_band" };
  const read = readSponsorship(text);
  if (read.result === "denied") return read;

  const all = sentences(text).filter((s) => OWN_WORDS.test(s));
  const own = all.filter((s) => !NOTICE.test(s));
  if (all.length && !own.length) return { result: "offered", evidence: all[0], reason: "nhs_notice" };
  const offer = own.some((s) => UNSURE.test(s)) ? undefined : own.find((s) => CLEAR_YES.test(s));
  return offer ? { result: "offered", evidence: offer } : { result: "none", evidence: null };
}

// Clinical titles the general rules file under Business ("Consultant Cardiologist") or Other.
const CLINICAL =
  /\b(?:consultant|\w+ologist|\w+iatrician|surgeon|registrar|fellow|practitioner|clinician|podiatr\w*|optometr\w*|phlebotom\w*|radiolog\w*|mammograph\w*|echocardiograph\w*|anaesthe\w*|biomedical|dispenser|theatre|ambulance|medicine|mental health|health visitor|recovery worker|ward manager|hca|rgn|rmn|odp|acp|anp|cns)\b/i;

export function readNhsCategory(title: string): ReturnType<typeof readCategory> {
  const category = readCategory(title);
  return (category === "business" || category === "other") && CLINICAL.test(title) ? "healthcare" : category;
}
