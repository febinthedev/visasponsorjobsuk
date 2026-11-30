// Display formatting for job facts. Dates are absolute ("28 November 2026"), not relative, so the
// same page can be cached and served to everyone.
const pounds = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP", maximumFractionDigits: 0 });
const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/London" });

export const formatPounds = (n: number) => pounds.format(n);

export function formatSalary(min: number | null, max: number | null): string | null {
  if (min !== null && max !== null) return min === max ? formatPounds(min) : `${formatPounds(min)} to ${formatPounds(max)}`;
  if (min !== null) return `From ${formatPounds(min)}`;
  if (max !== null) return `Up to ${formatPounds(max)}`;
  return null;
}

export const formatDate = (d: Date) => date.format(d);

// "London, England, United Kingdom" → "London": every job here is in the UK, so the country adds
// nothing. Up to two places are named; the rest are counted.
const COUNTRY = /^(united kingdom|uk|gb|great britain|england)$/i;
export function formatPlaces(locations: string[], isRemote: boolean): string {
  const places = [
    ...new Set(
      locations
        .map((l) => l.split(",").map((p) => p.trim()).filter((p) => p && !COUNTRY.test(p)).join(", "))
        .filter(Boolean),
    ),
  ];
  if (places.length === 0) return isRemote ? "Remote in the UK" : "United Kingdom";
  const named = places.slice(0, 2).join(", ") + (places.length > 2 ? ` and ${places.length - 2} more` : "");
  return isRemote ? `${named} or remote in the UK` : named;
}

const JOB_TYPES: Record<string, string> = {
  full_time: "full-time",
  part_time: "part-time",
  fixed_term: "fixed-term",
  zero_hours: "zero-hours or casual",
  freelance: "contract or freelance",
  early_careers: "early careers",
};
export function formatJobTypes(types: string[], contractMonths: number | null): string | null {
  if (types.length === 0) return null;
  const text = types
    .map((t) => (t === "fixed_term" && contractMonths ? `fixed-term (${contractMonths} months)` : (JOB_TYPES[t] ?? t)))
    .join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
