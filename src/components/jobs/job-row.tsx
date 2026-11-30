import Link from "next/link";
import { formatDate, formatPlaces, formatSalary } from "@/lib/jobs/format";
import type { JobListItem } from "@/lib/jobs/queries";
import { JobLabel } from "./job-label";

// One job in the results: what someone scans for first (title, label), then who, where and pay.
export function JobRow({ job }: { job: JobListItem }) {
  const salary = formatSalary(job.salary_min, job.salary_max);
  return (
    <li className="relative flex flex-col gap-2 py-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div className="flex min-w-0 flex-col gap-1">
        <h3 className="text-base leading-snug font-semibold text-balance">
          {/* The whole row is the link's click area (the ::after covers the row). */}
          <Link
            href={`/jobs/${job.id}`}
            className="rounded-sm underline-offset-4 outline-none after:absolute after:inset-0 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {job.title}
          </Link>
        </h3>
        <p className="text-sm font-medium">{job.employer}</p>
        <p className="flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-muted-foreground">
          <span>{formatPlaces(job.locations, job.is_remote)}</span>
          {salary && <span className="tabular-nums">{salary}</span>}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-3 sm:flex-col sm:items-end sm:gap-1.5">
        <JobLabel label={job.label} />
        <time dateTime={job.posted.toISOString()} className="text-xs text-muted-foreground">
          {formatDate(job.posted)}
        </time>
      </div>
    </li>
  );
}
