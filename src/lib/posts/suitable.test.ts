import { describe, expect, it } from "vitest";
import { isSuitable } from "./suitable";
import { candidate } from "./fixtures/candidate";

// Every case changes one thing about a job that passes, so a failure names the rule.
const suitable = (change: Parameters<typeof candidate>[0] = {}) => isSuitable(candidate(change));

describe("isSuitable", () => {
  it("accepts a full-time job with clear pay in a real town", () => {
    expect(suitable()).toBe(true);
  });

  it("needs both ends of the pay", () => {
    expect(suitable({ salary_min: null })).toBe(false);
    expect(suitable({ salary_max: null })).toBe(false);
  });

  // "£11,399-£12,931" is a GP's pay per session, and "£90,00 to £110,000" was read as £9,000.
  it("leaves out pay that looks misread", () => {
    expect(suitable({ salary_min: 11_399, salary_max: 12_931 })).toBe(false);
    expect(suitable({ salary_min: 9_000, salary_max: 110_000 })).toBe(false);
    expect(suitable({ salary_min: 44_000, salary_max: 92_000 })).toBe(false);
  });

  it("draws the pay limits at £15,000 and at double", () => {
    expect(suitable({ salary_min: 15_000, salary_max: 20_000 })).toBe(true);
    expect(suitable({ salary_min: 14_999, salary_max: 20_000 })).toBe(false);
    expect(suitable({ salary_min: 40_000, salary_max: 80_000 })).toBe(true);
    expect(suitable({ salary_min: 40_000, salary_max: 80_001 })).toBe(false);
  });

  it("needs a real town", () => {
    expect(suitable({ locations: ["TBC"] })).toBe(false);
    expect(suitable({ locations: ["Kent"] })).toBe(false);
  });

  it("needs full-time work, or an ad that doesn't say", () => {
    expect(suitable({ employment_types: [] })).toBe(true);
    expect(suitable({ employment_types: ["full_time", "part_time"] })).toBe(true);
    expect(suitable({ employment_types: ["fixed_term"] })).toBe(true);
    expect(suitable({ employment_types: ["part_time"] })).toBe(false);
    expect(suitable({ employment_types: ["part_time", "fixed_term"] })).toBe(false);
  });

  it("leaves out as-and-when work", () => {
    expect(suitable({ employment_types: ["full_time", "zero_hours"] })).toBe(false);
    expect(suitable({ title: "Bank Staff Nurse" })).toBe(false);
    expect(suitable({ title: "Staff Nurse (BANK)" })).toBe(false);
    expect(suitable({ title: "Banking Analyst" })).toBe(true);
  });

  it("leaves out titles over 70 characters", () => {
    expect(suitable({ title: "a".repeat(70) })).toBe(true);
    expect(suitable({ title: "a".repeat(71) })).toBe(false);
  });

  it("leaves out jobs already posted", () => {
    expect(suitable({ used: true })).toBe(false);
  });
});
