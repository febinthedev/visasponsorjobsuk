// The salary a hiring system stores apart from the ad text (Ashby compensation, Lever salaryRange,
// SmartRecruiters compensation), written as one line the labeller's salary reader understands:
// "Salary: £95,796 - £177,907 per year". Only UK pounds count; £0 placeholders are ignored.
export type ListedPay = { min?: number | null; max?: number | null; currency?: string | null; period?: string | null };

// "1 YEAR", "per-year-salary", "YEARLY", "per-hour-wage", "MONTHLY"… → "year", "hour", "month"…
function periodWord(period: string): string | null {
  const p = period.toLowerCase();
  for (const [word, re] of [["year", /year|annual/], ["month", /month/], ["week", /week/], ["day", /day|daily/], ["hour", /hour/]] as const) {
    if (re.test(p)) return word;
  }
  return null;
}

const pounds = (n: number) => `£${n.toLocaleString("en-GB", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

export function listedSalary({ min, max, currency, period }: ListedPay): string | null {
  if (currency?.toUpperCase() !== "GBP" || !period) return null;
  const per = periodWord(period);
  const lo = min && min > 0 ? min : null;
  const hi = max && max > 0 ? max : null;
  if (!per || (!lo && !hi)) return null;
  // "£40 - £50 per year" (SCALIAN, 2026-11-30) is a typo for thousands or an hourly rate: unreadable.
  if (per === "year" && (lo ?? hi)! < 1000) return null;
  const amount = lo && hi ? (lo === hi ? pounds(lo) : `${pounds(lo)} - ${pounds(hi)}`) : lo ? `from ${pounds(lo)}` : `up to ${pounds(hi!)}`;
  return `Salary: ${amount} per ${per}`;
}
