import Link from "next/link";
import { LABELS } from "@/db/schema";
import { filtersHref, type Filters } from "@/lib/jobs/filters";
import { LABEL_INFO } from "@/lib/jobs/labels";
import { JobLabel } from "./job-label";

// The four labels with what each means and how many jobs have it right now. Each is a link that
// shows that label's jobs (the home page starts on Sponsorship offered).
export function LabelKey({ filters, counts }: { filters: Filters; counts: Record<string, number> }) {
  return (
    <nav aria-label="Filter by sponsorship label">
      <ul className="grid gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-2 lg:grid-cols-4">
        {LABELS.map((label) => {
          const active = filters.labels.length === 1 && filters.labels[0] === label;
          const n = counts[label] ?? 0;
          return (
            <li key={label} className="flex">
              <Link
                href={filtersHref(filters, { labels: [label] })}
                aria-current={active ? "true" : undefined}
                className="flex w-full flex-col gap-2 bg-card p-4 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset aria-[current]:bg-muted"
              >
                <span className="flex items-center justify-between gap-3">
                  <JobLabel label={label} />
                  <span className="text-lg font-semibold tabular-nums">{n.toLocaleString("en-GB")}</span>
                </span>
                <span className="text-sm leading-snug text-muted-foreground">{LABEL_INFO[label].meaning}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
