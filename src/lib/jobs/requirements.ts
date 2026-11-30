// What the ad asks of candidates, as a short list for job seekers (founder 2026-11-30: the visa
// label judges the job, not the candidate, so show the employer's bar next to it). Not part of
// the label. Shows the years of experience the labeller read and a few common certificates.
// Degrees are left out: ads mention them in founder bios ("his PhD in AI") and "nice to haves",
// so a degree reading was wrong too often on the live ads (checked 2026-11-30).

// Certificates named in ads. Food Safety and HACCP count only with a level ("HACCP Lvl 3"):
// without one they're usually duties ("follow HACCP principles"), not qualifications.
const CERTIFICATES: { name: string; re: RegExp; needsLevel?: boolean }[] = [
  // Ads list these as alternatives ("ACA, ACCA or CIMA"), so they're one entry.
  { name: "an accountancy qualification (ACA, ACCA or CIMA)", re: /\b(?:ACA|ACCA|CIMA|ACMA)\b/g },
  { name: "Food Safety", re: /\bfood safety\b/gi, needsLevel: true },
  { name: "HACCP", re: /\bhaccp\b/gi, needsLevel: true },
  { name: "NEBOSH", re: /\bnebosh\b/gi },
  { name: "IOSH", re: /\biosh\b/gi },
  { name: "PRINCE2", re: /\bprince ?2\b/gi },
  { name: "PMP", re: /\bPMP\b/g },
  { name: "CIPD", re: /\bCIPD\b/g },
  { name: "CFA", re: /\bCFA\b/g },
  { name: "CSCS", re: /\bCSCS\b/g },
];
const LEVEL = /^\s*(?:level|lvl)\.?\s*(\d)/i;
// A certificate the ad calls a bonus ("…is advantageous", "(nice to have)") isn't asked for.
const OPTIONAL = /\b(?:a plus|nice to have|desirable|preferred|bonus|advantageous|ideally)\b/i;

function sentenceAt(text: string, i: number): string {
  const start = Math.max(text.lastIndexOf("\n", i), text.lastIndexOf(". ", i)) + 1;
  const end = text.slice(i).search(/\n|\.(?:\s|$)/);
  return text.slice(start, end < 0 ? undefined : i + end);
}

function certificates(text: string): string[] {
  const found: { name: string; at: number }[] = [];
  for (const c of CERTIFICATES) {
    for (const m of text.matchAll(c.re)) {
      const level = LEVEL.exec(text.slice(m.index! + m[0].length, m.index! + m[0].length + 12))?.[1];
      if ((c.needsLevel && !level) || OPTIONAL.test(sentenceAt(text, m.index!))) continue;
      found.push({ name: level ? `${c.name} Level ${level}` : c.name, at: m.index! });
      break;
    }
  }
  return found.sort((a, b) => a.at - b.at).map((f) => f.name);
}

export function readRequirements(text: string, minYears: number | null): string[] {
  const years = minYears === null ? [] : [`${minYears}+ ${minYears === 1 ? "year's" : "years'"} experience`];
  return [...years, ...certificates(text)];
}
