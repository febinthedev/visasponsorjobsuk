import { describe, expect, it } from "vitest";
import { readCategory } from "./category";

describe("readCategory", () => {
  it.each([
    ["Community Nurse - Inverness", "healthcare"],
    ["Live-in Care Assistant", "healthcare"],
    ["Senior MSK Physiotherapist", "healthcare"],
    ["Senior Software Engineer - Runtime Platform", "software_it"],
    ["Data Center IT Technician", "software_it"],
    ["Senior Data Scientist - Insights", "software_it"],
    ["Member of Technical Staff", "software_it"],
    ["Weld Engineering Technician", "engineering"],
    ["Site Services Engineer", "engineering"],
    ["Financial Accountant", "finance"],
    ["EME Tax Specialist", "finance"],
    ["CRM Marketing Manager - London", "marketing"],
    ["Account Executive, Mid-Market", "sales"],
    ["Sales Development Representative, EMEA", "sales"],
    ["Product Designer", "design"],
    ["Animator", "design"],
    ["Bank Early Years Educator", "education"],
    ["Maths Teacher", "education"],
    ["HR Business Partner", "business"],
    ["Procurement Officer", "business"],
    ["Cleaner", "other"],
    ["Relief Chef", "other"],
  ])("%s → %s", (title, category) => {
    expect(readCategory(title)).toBe(category);
  });

  // The category used to fall back on the job's occupation code; the codes were removed with
  // Likely eligible (founder 2026-12-01). These titles, found in live jobs on 2026-12-02, had a
  // category only through their code.
  it.each([
    ["Senior Solution Architect (German speaking)", "software_it"],
    ["Principal Enterprise Architect", "software_it"],
    ["Technical Architect", "software_it"],
    ["Technical Product Owner", "software_it"],
    ["Lead Delivery Manager", "software_it"],
    ["PostgreSQL DBA", "software_it"],
    ["Information Security Manager", "software_it"],
    ["Desktop Support Specialist - L3", "software_it"],
    ["Senior Vascular Sonographer", "healthcare"],
    ["Dietitian (rotational)", "healthcare"],
    ["General Practitioner", "healthcare"],
    ["Paediatrician (Associate)", "healthcare"],
    ["Senior Underwriter - Bridging", "finance"],
    ["Paraplanner (remote)", "finance"],
    ["Senior Credit Manager (Corporate)", "finance"],
    ["New Business Manager", "sales"],
    ["Bid Manager - EMEA", "sales"],
    ["Retail Supervisor", "sales"],
    ["Graduate Naval Architect", "engineering"],
    ["CNC Machinist", "engineering"],
    ["Production Planner", "engineering"],
    ["Customer Community Manager", "marketing"],
    ["Senior Demand Campaign Manager", "marketing"],
  ])("without an occupation code: %s → %s", (title, category) => {
    expect(readCategory(title)).toBe(category);
  });

  // Titles the new words above must not move (live jobs, 2026-12-02).
  it.each([
    ["Legal Cashier", "business"],
    ["Senior Product Manager (Retail Media)", "business"],
    ["Event Operations Associate at Retail Insights", "business"],
    ["Technical Support Engineer - Semiconductor Systems", "engineering"],
  ])("keeps %s → %s", (title, category) => {
    expect(readCategory(title)).toBe(category);
  });
});
