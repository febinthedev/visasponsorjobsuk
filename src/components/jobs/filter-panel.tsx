import Link from "next/link";
import { CheckIcon } from "lucide-react";
import { CATEGORIES } from "@/db/schema";
import { filtersHref, SOURCES, type Category, type Filters, type Source } from "@/lib/jobs/filters";
import { formatPounds } from "@/lib/jobs/format";

export const CATEGORY_NAMES: Record<Category, string> = {
  healthcare: "Healthcare",
  software_it: "Software and IT",
  engineering: "Engineering",
  finance: "Finance",
  business: "Business",
  marketing: "Marketing",
  sales: "Sales",
  design: "Design",
  education: "Education",
  other: "Other",
};

const SOURCE_NAMES: Record<Source, string> = { nhs: "NHS Jobs", schools: "Teaching Vacancies", employers: "Employers’ careers pages" };

// £41,700 is the general Skilled Worker threshold, so it's offered as its own step.
const SALARY_STEPS = [30_000, 41_700, 60_000, 80_000, 100_000];

function Option({ href, active, children, count }: { href: string; active: boolean; children: React.ReactNode; count?: number }) {
  return (
    <li>
      <Link
        href={href}
        aria-current={active ? "true" : undefined}
        className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 aria-[current]:font-semibold"
      >
        <span className="flex size-4 shrink-0 items-center justify-center">{active && <CheckIcon className="size-4" aria-hidden />}</span>
        <span className="flex-1">{children}</span>
        {count !== undefined && <span className="text-xs text-muted-foreground tabular-nums">{count.toLocaleString("en-GB")}</span>}
      </Link>
    </li>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-1">
      <h2 className="px-2 text-sm font-semibold">{title}</h2>
      <ul className="flex flex-col">{children}</ul>
    </section>
  );
}

// Filters as plain links: each shows how many jobs choosing it gives, and choosing the active
// option again clears it.
export function FilterPanel({ filters, categories, sources }: { filters: Filters; categories: Record<string, number>; sources: Record<string, number> }) {
  return (
    <div className="flex flex-col gap-6">
      <Group title="Advertised on">
        {SOURCES.map((s) => (
          <Option key={s} href={filtersHref(filters, { source: filters.source === s ? null : s })} active={filters.source === s} count={sources[s] ?? 0}>
            {SOURCE_NAMES[s]}
          </Option>
        ))}
      </Group>
      <Group title="Category">
        {CATEGORIES.map((c) => (
          <Option key={c} href={filtersHref(filters, { category: filters.category === c ? null : c })} active={filters.category === c} count={categories[c] ?? 0}>
            {CATEGORY_NAMES[c]}
          </Option>
        ))}
      </Group>
      <Group title="Salary stated in the ad">
        {SALARY_STEPS.map((s) => (
          <Option key={s} href={filtersHref(filters, { salary: filters.salary === s ? null : s })} active={filters.salary === s}>
            {formatPounds(s)} or more{s === 41_700 && <span className="block text-xs font-normal text-muted-foreground">The general visa salary threshold</span>}
          </Option>
        ))}
      </Group>
      <Group title="Where">
        <Option href={filtersHref(filters, { remote: !filters.remote })} active={filters.remote}>
          Remote in the UK
        </Option>
      </Group>
    </div>
  );
}
