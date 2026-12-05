import type { Metadata } from "next";
import { Suspense } from "react";
import { FilterPanel } from "@/components/jobs/filter-panel";
import { FilterSheet } from "@/components/jobs/filter-sheet";
import { LabelKey } from "@/components/jobs/label-key";
import { Results } from "@/components/jobs/results";
import { SearchForm } from "@/components/jobs/search-form";
import { Skeleton } from "@/components/ui/skeleton";
import { getSearchResults } from "@/lib/jobs/data";
import { DEFAULT_FILTERS, filtersHref, parseFilters } from "@/lib/jobs/filters";

export const metadata: Metadata = {
  title: { absolute: "VisaSponsorJobsUK: UK jobs from licensed visa sponsors" },
};

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 pt-10 pb-16 sm:pt-14">
      <header className="flex max-w-3xl flex-col gap-3">
        <h1 className="text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-5xl">Will this job sponsor your visa?</h1>
        <p className="max-w-2xl text-lg leading-relaxed text-pretty text-muted-foreground">
          Every job here is with an employer licensed by the Home Office to sponsor visas, and comes from its careers page or NHS Jobs. Each one is labelled, so you can see
          which jobs say they offer sponsorship.
        </p>
      </header>

      {/* The search reads the URL, so it streams in; the fallback keeps the page's shape. */}
      <Suspense fallback={<SearchSkeleton />}>
        <Search searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Search({ searchParams }: Pick<PageProps<"/">, "searchParams">) {
  const filters = parseFilters(await searchParams);
  const { jobs, total, labels, categories, sources } = await getSearchResults(filters);
  const active = filters.labels.length + Number(!!filters.category) + Number(!!filters.source) + Number(!!filters.salary) + Number(filters.remote);

  return (
    <>
      <div className="flex flex-col gap-4">
        <SearchForm filters={filters} />
        <LabelKey filters={filters} counts={labels} />
      </div>
      <div className="grid gap-8 lg:grid-cols-[15rem_1fr]">
        <aside aria-label="Filters" className="hidden lg:block">
          <FilterPanel filters={filters} categories={categories} sources={sources} />
        </aside>
        <div className="flex flex-col gap-4">
          <div className="lg:hidden">
            <FilterSheet key={filtersHref(filters)} activeCount={active}>
              <FilterPanel filters={filters} categories={categories} sources={sources} />
            </FilterSheet>
          </div>
          <Results filters={filters} jobs={jobs} total={total} />
        </div>
      </div>
    </>
  );
}

function SearchSkeleton() {
  return (
    <>
      <div className="flex flex-col gap-4">
        <SearchForm filters={DEFAULT_FILTERS} />
        <Skeleton className="h-32 w-full rounded-lg" />
      </div>
      <div className="grid gap-8 lg:grid-cols-[15rem_1fr]">
        <Skeleton className="hidden h-96 lg:block" />
        <div className="flex flex-col gap-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-20 w-full" />
          ))}
        </div>
      </div>
    </>
  );
}
