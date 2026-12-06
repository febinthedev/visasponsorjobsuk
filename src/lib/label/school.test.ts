import { describe, expect, it } from "vitest";
import { readSchoolCategory } from "./school";

// Real Teaching Vacancies titles that were filed under Business or Other (2026-12-06).
describe("readSchoolCategory", () => {
  it.each([
    "Headteacher",
    "Assistant Headteacher - Pastoral – Behaviour, Attendance and Inclusion",
    "Vice Principal",
    "Cover Supervisor",
    "PART-TIME SENCO - THREE DAYS A WEEK",
    "SENDCo",
    "Learning Support Assistant (LSA)",
    "Exam Invigilators",
    "Lunchtime Supervisor",
    "Pupil Support Assistant",
    "Key Stage 3 SEND Lead",
    "Year Manager",
  ])("files school roles under education: %s", (title) => expect(readSchoolCategory(title)).toBe("education"));

  it("leaves other jobs at schools where they'd be anywhere else", () => {
    expect(readSchoolCategory("Office Administrator")).toBe("business");
    expect(readSchoolCategory("Catering Assistant")).toBe("business");
    expect(readSchoolCategory("Finance Officer")).toBe("finance");
    expect(readSchoolCategory("Cleaner")).toBe("other");
    expect(readSchoolCategory("Caretaker")).toBe("other");
  });
});
