import { describe, expect, it } from "vitest";
import { readJobType } from "./job-type";

const read = (title: string, text = "") => readJobType(title, text);

describe("readJobType: employment types", () => {
  it.each([
    ["Senior Growth Marketer, 0-to-1 (12-months Fixed-Term Contract – Renewable)", "", ["fixed_term"], 12],
    ["Senior People Science Analyst (12 month FTC)", "", ["fixed_term"], 12],
    ["Data Analyst", "This is a 6 month fixed term contract.", ["fixed_term"], 6],
    ["Project Manager", "Fixed-term contract for 2 years.", ["fixed_term"], 24],
    ["HR Advisor - Maternity Cover", "", ["fixed_term"], null],
    ["6 months internship (Danish Speaker)", "", ["fixed_term", "early_careers"], 6],
    ["2027 – Internship, Infrastructure Engineer", "", ["fixed_term", "early_careers"], null],
    ["Graduate Software Engineer", "", ["early_careers"], null],
    ["Bank Early Years Educator", "", ["zero_hours"], null],
    ["Casual Bar Staff", "", ["zero_hours"], null],
    ["Locum Consultant Psychiatrist", "", ["zero_hours"], null],
    ["Part-time Pharmacist", "", ["part_time"], null],
    ["Pharmacist", "This is a part-time role, 20 hours per week.", ["part_time"], null],
    ["Freelance Animator", "", ["freelance"], null],
    ["Java Developer", "This is a contract role, outside IR35.", ["freelance"], null],
    ["Engineer", "This is a full-time, permanent role.", ["full_time"], null],
    ["Engineer", "", [], null],
  ])("%s / %s", (title, text, types, months) => {
    const r = read(title, text);
    expect(r.employment_types).toEqual(types);
    expect(r.contract_months).toBe(months);
  });

  it("ignores part-time and casual in company boilerplate", () => {
    expect(read("Engineer", "We offer flexible and part-time working for all our people, and a casual dress code.").employment_types).toEqual([]);
  });

  it("stated weekly hours under 30 mean part-time", () => {
    expect(read("Care Assistant", "Hours: 16 hours per week").employment_types).toEqual(["part_time"]);
  });

  it("keeps the phrase that set a blocking type, for checking labels", () => {
    expect(read("Pharmacist", "Great team. This is a part-time role, 20 hours per week.").evidence).toBe("part-time role");
  });
});

describe("readJobType: hours", () => {
  it("reads weekly hours", () => {
    expect(read("Engineer", "Working hours: 37.5 hours per week")).toMatchObject({ hours_per_week: 37.5, hours_text: "37.5 hours per week" });
    expect(read("Engineer", "40 hrs a week")).toMatchObject({ hours_per_week: 40 });
    expect(read("Engineer", "")).toMatchObject({ hours_per_week: null, hours_text: null });
  });
});

describe("readJobType: seniority and experience", () => {
  it.each([
    ["Senior Data Scientist", "", "senior"],
    ["Head of Network Architecture", "", "lead"],
    ["Engineering Lead, Payments", "", "lead"],
    ["Junior Developer", "", "junior"],
    ["Backend Engineer III", "", "senior"],
    ["Software Engineer II", "", "mid"],
    ["Graduate Software Engineer", "", "graduate"],
    ["Account Executive", "You have 5+ years of experience in SaaS sales.", "senior"],
    ["Account Executive", "At least 3 years' experience in sales.", "mid"],
    ["Account Executive", "1 year of experience in a similar role", "junior"],
    ["Account Executive", "", "unknown"],
  ])("%s → %s", (title, text, seniority) => {
    expect(read(title, text).seniority).toBe(seniority);
  });

  it("reads the years of experience asked for", () => {
    expect(read("Engineer", "Requires 5+ years of experience").min_years_experience).toBe(5);
    expect(read("Engineer", "3-5 years' experience").min_years_experience).toBe(3);
    expect(read("Engineer", "We have 10 years of history").min_years_experience).toBeNull();
  });
});
