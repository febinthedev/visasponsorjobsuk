import Link from "next/link";
import { SearchXIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Pagination, PaginationContent, PaginationItem, PaginationNext, PaginationPrevious } from "@/components/ui/pagination";
import { Separator } from "@/components/ui/separator";
import { DEFAULT_FILTERS, filtersHref, type Filters } from "@/lib/jobs/filters";
import { LABEL_INFO } from "@/lib/jobs/labels";
import { PAGE_SIZE, type JobListItem } from "@/lib/jobs/queries";
import { JobRow } from "./job-row";

export function Results({ filters, jobs, total }: { filters: Filters; jobs: JobListItem[]; total: number }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = filtersHref(filters, { page: 1 }) !== "/";

  if (jobs.length === 0) {
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <SearchXIcon />
          </EmptyMedia>
          <EmptyTitle>No jobs match this search</EmptyTitle>
          <EmptyDescription>Try fewer words, another town, or remove a filter.</EmptyDescription>
        </EmptyHeader>
        {filtered && (
          <EmptyContent>
            <Link href="/" className={buttonVariants({ variant: "outline" })}>
              Clear search and filters
            </Link>
          </EmptyContent>
        )}
      </Empty>
    );
  }

  return (
    <section aria-labelledby="results-heading" className="flex flex-col">
      <div className="flex items-baseline justify-between gap-4 pb-2">
        <h2 id="results-heading" className="text-sm text-muted-foreground">
          <span className="font-semibold text-foreground tabular-nums">{total.toLocaleString("en-GB")}</span> {total === 1 ? "job" : "jobs"}
          {filters.labels.length === 1 && ` labelled ${LABEL_INFO[filters.labels[0]].name}`}, newest first
        </h2>
        {filtered && (
          <Link href={filtersHref(DEFAULT_FILTERS)} className="rounded-sm text-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            Clear all
          </Link>
        )}
      </div>
      <Separator />
      <ol className="flex flex-col divide-y">
        {jobs.map((job) => (
          <JobRow key={job.id} job={job} />
        ))}
      </ol>
      {pages > 1 && (
        <>
          <Separator />
          <Pagination className="pt-4">
            <PaginationContent className="w-full justify-between">
              <PaginationItem>
                {filters.page > 1 && <PaginationPrevious href={filtersHref(filters, { page: filters.page - 1 })} />}
              </PaginationItem>
              <PaginationItem className="text-sm text-muted-foreground tabular-nums">
                Page {filters.page} of {pages.toLocaleString("en-GB")}
              </PaginationItem>
              <PaginationItem>
                {filters.page < pages && <PaginationNext href={filtersHref(filters, { page: filters.page + 1 })} />}
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        </>
      )}
    </section>
  );
}
