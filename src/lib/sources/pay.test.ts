import { describe, expect, it } from "vitest";
import { readSalary } from "@/lib/label/salary";
import { listedSalary } from "./pay";

// Pay as the hiring system stores it (2026-11-30): Ashby "1 YEAR", Lever "per-year-salary",
// SmartRecruiters "YEARLY". Only UK pounds are kept.
describe("listedSalary", () => {
  it.each([
    [{ min: 95796, max: 177907, currency: "GBP", period: "1 YEAR" }, "Salary: £95,796 - £177,907 per year"],
    [{ min: 48000, max: 53000, currency: "GBP", period: "per-year-salary" }, "Salary: £48,000 - £53,000 per year"],
    [{ min: 50000, max: 60000, currency: "GBP", period: "YEARLY" }, "Salary: £50,000 - £60,000 per year"],
    [{ min: 12.71, max: 14.5, currency: "GBP", period: "per-hour-wage" }, "Salary: £12.71 - £14.50 per hour"],
    [{ min: 3000, max: null, currency: "GBP", period: "MONTHLY" }, "Salary: from £3,000 per month"],
    [{ min: null, max: 34729, currency: "GBP", period: "YEARLY" }, "Salary: up to £34,729 per year"],
    [{ min: 45000, max: 45000, currency: "GBP", period: "1 YEAR" }, "Salary: £45,000 per year"],
  ])("writes %j as %s", (pay, text) => {
    expect(listedSalary(pay)).toBe(text);
  });

  it.each([
    { min: 290000, max: 426300, currency: "USD", period: "1 YEAR" }, // not pounds
    { min: 0, max: 0, currency: "GBP", period: "1 YEAR" }, // Airwallex's "£0" placeholder
    { min: null, max: null, currency: "GBP", period: "YEARLY" },
    { min: 50000, max: 60000, currency: "GBP", period: "one-time" }, // not a pay period
    { min: 40, max: 50, currency: "GBP", period: "per-year-salary" }, // SCALIAN (2026-11-30): "£40 - £50 per year" can't be a yearly salary
  ])("gives nothing for %j", (pay) => {
    expect(listedSalary(pay)).toBeNull();
  });

  it("is read by the labeller's salary reader, lower end first", () => {
    expect(readSalary(listedSalary({ min: 95796, max: 177907, currency: "GBP", period: "1 YEAR" })!)).toMatchObject({ min: 95796, max: 177907 });
    expect(readSalary(listedSalary({ min: 3000, max: 3500, currency: "GBP", period: "MONTHLY" })!)).toMatchObject({ min: 36000 });
  });
});
