// Browsing category (blueprint list), from title keywords first, then the occupation code.
// Checked in order: the first rule that fits wins (so "Financial Accountant" is finance before
// "account" can make it sales, and "Software Engineer" is software before "engineer" is engineering).
import type { CATEGORIES } from "@/db/schema";

type Category = (typeof CATEGORIES)[number];

const TITLE_RULES: [Category, RegExp][] = [
  ["healthcare", /\b(nurse|nursing|care (assistant|worker)|carer|support worker|physio\w*|clinical|clinic|doctor|gp|medical|pharmac\w*|dental|dentist|midwi\w*|healthcare|therapist|psycholog\w*|psychiatr\w*|psychotherap\w*|radiograph\w*|paramedic|counsellor)\b/i],
  ["education", /\b(teacher|teaching|lecturer|tutor|educator|early years|nursery|school|education)\b/i],
  ["software_it", /\b(software|developer|programmer|devops|sre|site reliability|backend|back end|frontend|front end|full ?stack|it|data (scientist|engineer|analyst)|machine learning|ml|ai|cyber|security engineer|network engineer|cloud|technical staff|solutions architect|qa|test automation)\b/i],
  ["design", /\b(designer|ux|ui|animator|illustrator|artist|creative|motion)\b/i],
  ["marketing", /\b(marketing|marketer|seo|content|brand|social media|communications|pr)\b/i],
  ["finance", /\b(accountant|accounting|accounts payable|finance|financial|tax|audit\w*|actuar\w*|payroll|treasury|fp&a|controller|bookkeep\w*|investment)\b/i],
  ["sales", /\b(sales|account (executive|manager|director)|business development|bdr|sdr|partnerships?)\b/i],
  ["engineering", /\b(engineer\w*|technician|mechanic|welder|weld\w*|electrician|fitter|manufactur\w*)\b/i],
  ["business", /\b(hr|human resources|people|recruit\w*|talent|operations|admin\w*|assistant|project manager|programme manager|product manager|consultant|legal|lawyer|counsel|solicitor|paralegal|procurement|buyer|analyst|strategy|customer success|compliance|risk|business partner)\b/i],
];

// Occupation code prefixes, longest first.
const SOC_RULES: [string, Category][] = [
  ["2432", "marketing"], ["3554", "marketing"], ["3556", "sales"],
  ["213", "software_it"], ["313", "software_it"], ["321", "healthcare"], ["613", "healthcare"],
  ["242", "finance"], ["353", "finance"], ["212", "engineering"], ["311", "engineering"], ["312", "engineering"], ["354", "sales"],
  ["22", "healthcare"], ["23", "education"],
  ["52", "engineering"], ["53", "engineering"], ["7", "sales"], // 52 metal/electrical, 53 construction (54xx chefs etc. aren't)
];

export function readCategory(title: string, socCode: string | null): Category {
  const t = title.replace(/health (and|&) safety/gi, "");
  for (const [category, re] of TITLE_RULES) if (re.test(t)) return category;
  if (socCode) for (const [prefix, category] of SOC_RULES) if (socCode.startsWith(prefix)) return category;
  return "other";
}
