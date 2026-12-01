import { describe, expect, it } from "vitest";
import { readSalary } from "./salary";

// Phrases copied from real collected ads (2026-11-28).
describe("readSalary", () => {
  it.each([
    ["Salary £40,000 - £50,000", 40000, 50000],
    ["£55,000—£65,000 GBP", 55000, 65000],
    ["NHS Band 6 Salary: £37,338 - £44,962 per annum", 37338, 44962],
    ["Salary: £30,000 to £35,000 DOE", 30000, 35000],
    ["£45k – £55k", 45000, 55000],
    ["The salary is £40-50k plus benefits", 40000, 50000],
    ["- £45,000 per annum", 45000, 45000],
    ["Salary: £3,000 per month", 36000, 36000],
    ["- £12.50 per hour", 24375, 24375], // 37.5 hours a week, 52 weeks
    ["Day rate: £300 per day", 78000, 78000],
    ["This is in line with a £50,000 base salary plus an uncapped performance bonus", 50000, 50000],
  ])("reads %s", (text, min, max) => {
    expect(readSalary(text)).toMatchObject({ min, max });
  });

  it("keeps the phrase it read, for checking labels", () => {
    expect(readSalary("About us.\nSalary: £30,000 to £35,000 DOE\nBenefits.")?.text).toBe("£30,000 to £35,000");
  });

  it("'up to' gives only a top figure: no lower end, so it can't meet a threshold", () => {
    expect(readSalary("- Salary: Up to £60,000 per year")).toMatchObject({ min: null, max: 60000 });
    expect(readSalary("Competitive salary of up to £45,000 depending on experience")).toMatchObject({ min: null, max: 45000 });
  });

  it("uses the stated weekly hours for hourly pay", () => {
    expect(readSalary("£15 per hour", 40)).toMatchObject({ min: 31200 });
  });

  it.each([
    "- Uncapped £500 refer a friend scheme.",
    "Referral Bonus: Earn £250 per referral through our Care Friends scheme.",
    "- Total first-year salary is expected to be £60,000–£80,000 (based on average-high performance).",
    "Learning: €1,000/£850 yearly allowance",
    "We have raised more than £50m in funding and our investors include Molten Ventures.",
    "the businesses on our platform generated £2bn for the UK economy",
    "- £1,000 training and conference budget for individual and group development",
    "- Bonus: Potential to earn a further £5,000 in bonus",
    "OTE £80,000",
    "- Up to £500/€500 home office allowance",
    "Competitive salary and benefits",
  ])("ignores money that isn't the salary: %s", (text) => {
    expect(readSalary(text)).toBeNull();
  });

  it("never reads a range across a line break (real Aramark ad: salary, then hours on the next line)", () => {
    expect(readSalary("What we offer:\n\n- Annual salary £35,460.17\n- 40 hours per week, 5 days over 7")).toMatchObject({ min: 35460, max: 35460, text: "£35,460.17" });
  });

  it("ignores a 'top' figure below the bottom one", () => {
    expect(readSalary("Salary: £40,000 - 5 days a week")).toMatchObject({ min: 40000, max: 40000 });
  });

  // Found in the 2026-12-01 audit of every Likely eligible job: commission-only pay, a deal size and
  // total compensation were read as basic pay, which the Home Office counts alone (founder 2026-12-01).
  it.each([
    "In the UK, the OTE (On-Target Earnings) compensation range for this role is £106,000 - £127,500.", // Grafana Labs
    "Type: Full-time Salary: £65-80K OTE *If your salary expectations do not meet our banding, please do still apply", // Zen Educate
    "Compensation £100K - £130K total compensation (base salary + bonus)", // Galatea
    "Run a team of four enterprise Account Executives selling £100k to £200k ARR deals to CTOs and CFOs", // BlueOptima
    "- At least three years leading enterprise SaaS sales teams closing £100k+ ARR deals",
  ])("ignores pay that isn't basic salary (audit 2026-12-01): %s", (text) => {
    expect(readSalary(text)).toBeNull();
  });

  it.each([
    ["Base Salary Range £45,000—£75,000 GBP On-Target Earnings £56,250—£93,750 GBP", 45000],
    ["Base Salary Range\n£45,000—£75,000 GBP\n\nOn-Target Earnings\n£56,250—£93,750 GBP", 45000], // Hudl, as written
    ["Base salary range: £62,400.00 – £93,600.00 + 30% OTE", 62400], // GoCardless
    ["OTE £80,000, base salary £50,000", 50000],
    ["Salary: £50,000 + OTE", 50000],
  ])("still reads basic pay given next to OTE: %s", (text, min) => {
    expect(readSalary(text)).toMatchObject({ min });
  });

  it("takes the first real salary, skipping bonus figures before it", () => {
    expect(readSalary("- Uncapped £500 refer a friend scheme.\n- £24,000 per annum")).toMatchObject({ min: 24000 });
  });
});
