// Job type, contract length, hours, seniority and experience, read from the title and the ad.
// Titles are trusted more than ad text: ad text is full of company boilerplate ("we offer
// part-time working", "casual dress"), so in the text only explicit statements count
// ("This is a part-time role"). An empty type list means the ad didn't say (blueprint).
import { EMPLOYMENT_TYPES, type SENIORITIES } from "@/db/schema";

type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];
export type JobType = {
  employment_types: EmploymentType[];
  contract_months: number | null; // for fixed-term jobs, if stated
  hours_per_week: number | null;
  hours_text: string | null;
  seniority: (typeof SENIORITIES)[number];
  min_years_experience: number | null;
  evidence: string | null; // the phrase behind a type that blocks Likely eligible
};

const EARLY = /\b(graduate|intern(ship)?|apprentice(ship)?|trainee|placement|entry[- ]level|early careers?|class of 20\d\d|20\d\d start)\b/i;
const RULES: { type: EmploymentType; title?: RegExp; text?: RegExp }[] = [
  { type: "full_time", title: /\bfull[- ]time\b|\bpermanent\b/i, text: /\bfull[- ]time\b|\bpermanent (role|position|contract|basis|job)\b/i },
  {
    type: "part_time",
    title: /\bpart[- ]time\b/i,
    text: /\bpart[- ]time (role|position|contract|basis|job|post)\b|\b(role|position|job|post) is part[- ]time\b|\bjob type:?\s*part[- ]time\b/i,
  },
  {
    type: "fixed_term",
    title: /\bfixed[- ]term\b|\bftc\b|\b(maternity|paternity|parental)( leave)? cover\b|\btemporary\b|\btemp\b|\bsecondment\b|\bintern(ship)?\b|\bplacement\b/i,
    text: /\bfixed[- ]term (contract|role|position|basis)\b|\bftc\b|\btemporary (role|position|contract|basis)\b|\b(maternity|paternity|parental)( leave)? cover\b/i,
  },
  {
    type: "zero_hours",
    title: /\bzero[- ]hours?\b|\bcasual\b|\blocum\b|\bsessional\b|\bad[- ]hoc\b|^bank\b|\(bank\)|\bbank (staff|worker|nurse|carer|shifts?)\b/i,
    text: /\bzero[- ]hours? (contract|role|basis)\b|\bcasual (role|contract|basis|position)\b|\bbank (contract|basis|role|position)\b/i,
  },
  {
    type: "freelance",
    title: /\bfreelancer?\b|\bcontractor\b|\bday rate\b/i,
    text: /\bfreelance (role|basis|contract|position)\b|\b(inside|outside) ir35\b|\bcontract (role|position)\b|\bday rate\b/i,
  },
  { type: "early_careers", title: EARLY },
];

const MONTHS = [
  { re: /(\d{1,2})[- ]?months?\b[^.\n]{0,30}?(?:contract|ftc|fixed|internship|cover|secondment|placement)/i, per: 1 },
  { re: /(?:fixed[- ]term|ftc|contract|internship)[^.\n]{0,30}?(\d{1,2})[- ]?months?\b/i, per: 1 },
  { re: /(\d)[- ]?years?\b[^.\n]{0,20}?(?:contract|ftc|fixed)/i, per: 12 },
  { re: /(?:fixed[- ]term|ftc|contract)[^.\n]{0,20}?(\d)[- ]?years?\b/i, per: 12 },
];
const HOURS = /(\d{1,2}(?:\.\d{1,2})?)\s*(?:hours|hrs)\s*(?:per|a|\/|each)\s*week/i;
const YEARS = /(\d{1,2})\s*\+?\s*(?:(?:-|–|to)\s*\d{1,2}\s*\+?\s*)?years?['’]?\s*(?:of\s+)?(?:[a-z-]+\s+){0,3}?experience/i;

function seniorityFrom(title: string, years: number | null): JobType["seniority"] {
  if (EARLY.test(title)) return "graduate";
  if (/\b(head of|director|vp|vice president|chief|lead|cto|cfo|ceo|coo)\b/i.test(title)) return "lead";
  if (/\b(senior|sr\.?|principal|staff)\b|\b(iii|iv)\b/i.test(title)) return "senior";
  if (/\b(junior|jr\.?)\b/i.test(title)) return "junior";
  if (/\bmid[- ]?(level|weight)\b|\bii\b/i.test(title)) return "mid";
  if (years === null) return "unknown";
  return years <= 1 ? "junior" : years < 5 ? "mid" : "senior";
}

export function readJobType(title: string, text: string): JobType {
  const hoursMatch = text.match(HOURS);
  const hours = hoursMatch && Number(hoursMatch[1]) >= 4 && Number(hoursMatch[1]) <= 60 ? Number(hoursMatch[1]) : null;

  const found = new Set<EmploymentType>();
  let evidence: string | null = null;
  for (const r of RULES) {
    const m = (r.title && title.match(r.title)) || (r.text && text.match(r.text));
    if (!m) continue;
    found.add(r.type);
    if (!evidence && r.type !== "full_time" && r.type !== "early_careers") evidence = m[0];
  }
  if (hours !== null && hours < 30 && !found.has("full_time")) {
    found.add("part_time");
    evidence ??= hoursMatch![0];
  }

  let contract_months: number | null = null;
  if (found.has("fixed_term")) {
    for (const { re, per } of MONTHS) {
      const m = `${title}\n${text}`.match(re);
      if (m) {
        contract_months = Number(m[1]) * per;
        break;
      }
    }
  }

  const y = text.match(YEARS);
  const min_years_experience = y && Number(y[1]) <= 20 ? Number(y[1]) : null;

  return {
    employment_types: EMPLOYMENT_TYPES.filter((t) => found.has(t)),
    contract_months,
    hours_per_week: hours,
    hours_text: hours !== null ? hoursMatch![0] : null,
    seniority: seniorityFrom(title, min_years_experience),
    min_years_experience,
    evidence,
  };
}
