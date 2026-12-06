// Job search filters, kept in the URL so every search is a shareable, crawlable link and filters
// work without JavaScript. Anything not allowed is ignored rather than causing an error.
import { CATEGORIES, LABELS } from "@/db/schema";

export type Label = (typeof LABELS)[number];
export type Category = (typeof CATEGORIES)[number];
// Where a job is advertised: NHS Jobs (used by some private employers too), Teaching Vacancies
// (schools, trusts and colleges) or employers' careers pages.
export const SOURCES = ["nhs", "schools", "employers"] as const;
export type Source = (typeof SOURCES)[number];
export type Filters = {
  q: string; // words to search for in the title and description
  location: string; // part of a place name, e.g. "London"
  labels: Label[]; // defaults to Sponsorship offered (the site's main users need sponsorship)
  category: Category | null;
  source: Source | null;
  salary: number | null; // minimum stated salary, £ a year
  remote: boolean;
  page: number;
};

// With no label chosen, only Sponsorship offered jobs are shown (founder decision 2026-11-30);
// the other labels are one click away in the label key.
const DEFAULT_LABELS: Label[] = ["sponsorship_offered"];
export const DEFAULT_FILTERS: Filters = { q: "", location: "", labels: DEFAULT_LABELS, category: null, source: null, salary: null, remote: false, page: 1 };
const MAX_PAGE = 500;

type Params = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const all = (v: string | string[] | undefined) => (Array.isArray(v) ? v : v ? [v] : []);

export function parseFilters(params: Params): Filters {
  const salary = Number(first(params.salary));
  const page = Number(first(params.page));
  const category = first(params.category);
  const labels = LABELS.filter((l) => all(params.label).includes(l));
  return {
    q: first(params.q).trim().slice(0, 100),
    location: first(params.location).trim().slice(0, 60),
    labels: labels.length ? labels : DEFAULT_LABELS,
    category: (CATEGORIES as readonly string[]).includes(category) ? (category as Category) : null,
    source: SOURCES.find((s) => s === first(params.source)) ?? null,
    salary: Number.isInteger(salary) && salary > 0 && salary <= 1_000_000 ? salary : null,
    remote: first(params.remote) === "1",
    page: Number.isInteger(page) && page > 1 ? Math.min(page, MAX_PAGE) : 1,
  };
}

// A link to the search page with these filters, optionally changed. Changing any filter other
// than the page goes back to page 1, so people never land on an empty page.
export function filtersHref(filters: Filters, change: Partial<Filters> = {}): string {
  const f = { ...filters, ...change, page: "page" in change ? change.page! : Object.keys(change).length ? 1 : filters.page };
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.location) p.set("location", f.location);
  const isDefault = f.labels.length === DEFAULT_LABELS.length && f.labels.every((l) => DEFAULT_LABELS.includes(l));
  if (!isDefault) for (const l of f.labels) p.append("label", l);
  if (f.category) p.set("category", f.category);
  if (f.source) p.set("source", f.source);
  if (f.salary) p.set("salary", String(f.salary));
  if (f.remote) p.set("remote", "1");
  if (f.page > 1) p.set("page", String(f.page));
  const qs = p.toString();
  return qs ? `/?${qs}` : "/";
}
