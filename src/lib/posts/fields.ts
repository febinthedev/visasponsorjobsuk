// The fields a post can be about (design §4.1). Healthcare is about 80% of sponsored jobs, so it's
// split into its professions, read from the job title; the other fields are the stored category.
export type Uniform = "scrubs" | "hivis" | "hoodie" | "blazer";

type FieldDef = {
  key: string;
  name: string; // in the page's list
  word: string; // "6 UK {word} jobs"
  people: string; // "{people} wanted"
  uniform: Uniform;
  title?: RegExp;
  not?: RegExp;
};

// The professions are in matching order: a title belongs to the first one it fits. Doctors come last
// because "Consultant" appears in the others' titles.
export const FIELDS = [
  { key: "nursing", name: "Nursing", word: "nursing", people: "Nurses", uniform: "scrubs", title: /\b(nurses?|nursing|sister|matron)\b/i, not: /\b(nursery|dental|veterinary) nurse|\bnursing (associate|assistant)/i },
  { key: "midwives", name: "Midwives", word: "midwifery", people: "Midwives", uniform: "scrubs", title: /\bmidwi(fe|ves|fery)\b/i },
  { key: "therapists", name: "Therapists", word: "therapy", people: "Therapists", uniform: "scrubs", title: /therapists?\b|\b(physio|psycho|occupational |language )therapy\b|podiatrist|dieti[ct]ian|osteopath/i },
  { key: "psychology", name: "Psychology", word: "psychology", people: "Psychologists", uniform: "blazer", title: /psycholog/i },
  { key: "pharmacy", name: "Pharmacy", word: "pharmacy", people: "Pharmacy staff", uniform: "scrubs", title: /\bpharmac(y|ies|ists?)\b/i },
  { key: "imaging", name: "Imaging", word: "radiography", people: "Radiographers", uniform: "scrubs", title: /radiograph|sonograph/i },
  {
    key: "doctors", name: "Doctors", word: "doctor", people: "Doctors", uniform: "scrubs",
    title: /\b(doctor|consultant|registrar|fellow|physician|surgeon|gp|general practitioner|psychiatrist|ana?esthetist)\b/i,
    not: /paramedic|physicians? associate|scientist|\bphysiologist|engineer|administrator|receptionist|practice manager|epidemiology training/i,
  },
  { key: "healthcare", name: "All healthcare", word: "healthcare", people: "Healthcare staff", uniform: "scrubs" },
  { key: "business", name: "Business", word: "business", people: "Business staff", uniform: "blazer" },
  { key: "software_it", name: "Software and IT", word: "tech", people: "Tech staff", uniform: "hoodie" },
  { key: "finance", name: "Finance", word: "finance", people: "Finance staff", uniform: "blazer" },
  { key: "engineering", name: "Engineering", word: "engineering", people: "Engineers", uniform: "hivis" },
  { key: "education", name: "Education", word: "education", people: "Education staff", uniform: "blazer" },
  { key: "sales", name: "Sales", word: "sales", people: "Sales staff", uniform: "blazer" },
  { key: "marketing", name: "Marketing", word: "marketing", people: "Marketing staff", uniform: "blazer" },
  { key: "design", name: "Design", word: "design", people: "Designers", uniform: "blazer" },
  // Only with a place.
  { key: "any", name: "Any field", word: "", people: "Staff", uniform: "blazer" },
] as const satisfies readonly FieldDef[];

export type FieldKey = (typeof FIELDS)[number]["key"];

const ALL: readonly (FieldDef & { key: FieldKey })[] = FIELDS;
const PROFESSIONS = ALL.filter((f) => f.title);

export const fieldOf = (key: FieldKey) => ALL.find((f) => f.key === key)!;

export function inField(job: { title: string; category: string | null }, key: FieldKey): boolean {
  if (key === "any") return true;
  if (!fieldOf(key).title) return job.category === key;
  if (job.category !== "healthcare") return false;
  return PROFESSIONS.find((f) => f.title!.test(job.title) && !f.not?.test(job.title))?.key === key;
}
