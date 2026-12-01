// The salary stated in an ad, as £ per year (blueprint: hourly, daily, weekly and monthly pay are
// converted; for a range the lower end is what counts). Only figures that read as the job's pay
// are taken: referral bonuses, allowances, budgets, funding, OTE and "total compensation" are not
// guaranteed basic pay, so they're skipped. "Up to £X" has no lower end (min = null).
export type Salary = { text: string; min: number | null; max: number | null };

// A range ("£40,000 - £50,000") must stay on one line: "£35,460\n- 40 hours" isn't one.
const MONEY =
  /(up ?to|from|starting (?:at|from))?\s*£[ \t]?(\d[\d,]*(?:\.\d+)?)[ \t]*(k)?(?:[ \t]*(?:-|–|—|to)[ \t]*£?[ \t]?(\d[\d,]*(?:\.\d+)?)[ \t]*(k)?)?(\s*gbp)?(?:\s*(?:per|an?|\/|p\.?)\s*(annum|year|yr|hour|hr|day|week|wk|month)\b|\s*(p\.?a\.?)(?=\W|$))?/gi;

// Words just before or after a figure that mean it isn't the salary.
const NOISE_BEFORE = /refer|bonus|allowance|stipend|budget|fund|raised|revenue|turnover|insurance|excess|equity|shares?\b|\broi\b|econom|lunch|dinner|wellness|learning|training|home office|wfh|relocation|first[- ]year|commission|worth|spend|cost|saving|price|fee/i;
// "£65-80K OTE", "£100K - £130K total compensation", "selling £100k to £200k ARR deals" (audit
// 2026-12-01). Only on the figure's own line, and not when it labels the next figure: "£75,000 GBP
// On-Target Earnings £56,250".
const NOISE_AFTER =
  /^\s*(?:m|bn|million|billion)\b|^[ \t]*(?:ote|on[- ]target|total)\b(?![^£\n]{0,25}£)|^\s*\+?\s*(?:arr|acv|tcv|mrr|deals?)\b|refer|bonus|allowance|budget|stipend|training|excess|cover|equity|share|funding|voucher|credit|discount/i;
// The last pay word in the sentence before a figure says what it is: "the OTE (On-Target Earnings)
// compensation range for this role is £106,000" isn't basic pay, but in "OTE £80,000, base salary
// £50,000" the second figure is (audit 2026-12-01).
const PAY_WORD = /\bote\b|on[- ]target|\btotal\b|\bbase\b|\bbasic\b|\bsalary\b/gi;
const notBasicPay = (sentence: string) => /^(?:ote|on.target|total)$/i.test([...sentence.matchAll(PAY_WORD)].pop()?.[0] ?? "");
const SALARY_BEFORE = /salary|base pay|basic pay|pay range|pay:|rate of pay|day rate|hourly rate|pay rate|compensation|wage|band \d|remuneration/i;
const SALARY_AFTER = /^\s*\(?(?:base|basic|annual)?\s*(?:salary|pay\b)/i;

const PER_YEAR: Record<string, number | "hours"> = { annum: 1, year: 1, yr: 1, month: 12, week: 52, wk: 52, day: 260, hour: "hours", hr: "hours" };

export function readSalary(text: string, hoursPerWeek?: number | null): Salary | null {
  for (const m of text.matchAll(MONEY)) {
    const [whole, bound, a, aK, b, bK, gbp, period, pa] = m;
    const start = m.index! + whole.indexOf("£");
    const before = text.slice(Math.max(0, m.index! - 40), m.index!).split("\n").pop()!;
    const after = text.slice(m.index! + whole.length, m.index! + whole.length + 25);
    const sentence = text.slice(Math.max(0, m.index! - 150), m.index!).split(/\n|[.!?]\s/).pop()!;
    if (NOISE_BEFORE.test(before) || NOISE_AFTER.test(after) || notBasicPay(sentence)) continue;

    const num = (s: string) => Number(s.replace(/,/g, ""));
    let lo = num(a);
    let hi = b ? num(b) : null;
    if (aK || (bK && lo < 1000)) lo *= 1000; // "£45k", and "£40-50k"
    if (hi !== null && bK) hi *= 1000;
    if (hi !== null && hi < lo) hi = null; // "£40,000 - 5 days a week": not a range

    const per = period ? PER_YEAR[period.toLowerCase()] : pa ? 1 : null;
    const isRange = hi !== null;
    // Accept only figures that read as pay: a salary word nearby, a pay period, "GBP", or a range.
    if (!SALARY_BEFORE.test(before) && !SALARY_AFTER.test(after) && !per && !gbp && !isRange) continue;

    const factor = per === "hours" ? (hoursPerWeek ?? 37.5) * 52 : (per ?? 1);
    const yearly = (v: number | null) => (v === null ? null : Math.round(v * factor));
    let [min, max] = [yearly(lo), yearly(hi ?? lo)];
    if (min! < 8_000 || max! > 1_000_000) continue; // not a plausible yearly salary
    if (/up ?to/i.test(bound ?? "")) min = null;
    if (/from|starting/i.test(bound ?? "")) max = null;
    return { text: text.slice(start, m.index! + whole.length).trim(), min, max };
  }
  return null;
}
