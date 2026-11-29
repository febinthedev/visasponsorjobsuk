import { describe, expect, it } from "vitest";
import { readCategory } from "./category";

describe("readCategory", () => {
  it.each([
    ["Community Nurse - Inverness", null, "healthcare"],
    ["Live-in Care Assistant", null, "healthcare"],
    ["Senior MSK Physiotherapist", null, "healthcare"],
    ["Senior Software Engineer - Runtime Platform", null, "software_it"],
    ["Data Center IT Technician", null, "software_it"],
    ["Senior Data Scientist - Insights", null, "software_it"],
    ["Weld Engineering Technician", null, "engineering"],
    ["Site Services Engineer", null, "engineering"],
    ["Financial Accountant", null, "finance"],
    ["EME Tax Specialist", null, "finance"],
    ["CRM Marketing Manager - London", null, "marketing"],
    ["Account Executive, Mid-Market", null, "sales"],
    ["Sales Development Representative, EMEA", null, "sales"],
    ["Product Designer", null, "design"],
    ["Animator", null, "design"],
    ["Bank Early Years Educator", null, "education"],
    ["Maths Teacher", null, "education"],
    ["HR Business Partner", null, "business"],
    ["Procurement Officer", null, "business"],
    ["Cleaner", null, "other"],
  ])("%s → %s", (title, soc, category) => {
    expect(readCategory(title, soc)).toBe(category);
  });

  it("uses the occupation code when the title has no keyword", () => {
    expect(readCategory("Member of Technical Staff", "2134")).toBe("software_it");
    expect(readCategory("Clinic Director", "2211")).toBe("healthcare");
    expect(readCategory("Welding Supervisor", "5215")).toBe("engineering");
  });

  it("chefs and other skilled trades outside metal, electrical and construction aren't engineering", () => {
    expect(readCategory("Relief Chef", "5434")).toBe("other");
  });
});
