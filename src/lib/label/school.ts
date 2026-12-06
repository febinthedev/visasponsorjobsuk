// Teaching Vacancies ads: school roles the general rules file under Business ("Learning Support
// Assistant") or Other ("Headteacher", "Cover Supervisor"). Other jobs at schools keep their own
// category ("Office Administrator", "Cleaner").
import { readCategory } from "./category";

const SCHOOL_ROLE =
  /\b(?:head ?teacher|principal|head of (?:year|school|phase|learning|inclusion|department)|cover (?:supervisor|coach)|sen(?:d)?co|send|sen|learning support|teaching assistant|hlta|lsa|invigilat\w*|exams? officer|pastoral|behaviour|attendance|inclusion|pupil|key stage|eyfs|year (?:manager|leader|team leader)|lunchtime supervisor|mid ?day supervisor|playworker)\b/i;

export function readSchoolCategory(title: string): ReturnType<typeof readCategory> {
  const category = readCategory(title);
  return (category === "business" || category === "other") && SCHOOL_ROLE.test(title) ? "education" : category;
}
