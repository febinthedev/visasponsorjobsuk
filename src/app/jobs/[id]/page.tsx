import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ExternalLinkIcon } from "lucide-react";
import { JobLabel } from "@/components/jobs/job-label";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { buttonVariants } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { getJobById, getRecentJobIds } from "@/lib/jobs/data";
import { formatDate, formatJobTypes, formatPlaces, formatSalary } from "@/lib/jobs/format";
import { readRequirements } from "@/lib/jobs/requirements";
import { explainLabel, LABEL_INFO, NEW_ENTRANT_HELP } from "@/lib/jobs/labels";
import type { JobDetail } from "@/lib/jobs/queries";
import { sanitizeDescription } from "@/lib/jobs/sanitize";

const SYSTEM_NAMES: Record<string, string> = { greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby", smartrecruiters: "SmartRecruiters", workable: "Workable" };

// Prerender the newest jobs at build time; any other job renders on its first visit and is cached.
export async function generateStaticParams() {
  const ids = await getRecentJobIds(50);
  return (ids.length ? ids : [0]).map((id) => ({ id: String(id) }));
}

async function loadJob(id: string): Promise<JobDetail> {
  const n = Number(id);
  const job = Number.isSafeInteger(n) && n > 0 ? await getJobById(n) : null;
  if (!job) notFound(); // closed, unlabelled or never existed
  return job;
}

export async function generateMetadata({ params }: PageProps<"/jobs/[id]">): Promise<Metadata> {
  const job = await loadJob((await params).id);
  return {
    title: `${job.title} at ${job.employer}`,
    description: `${LABEL_INFO[job.label].name}. ${job.title} at ${job.employer}, ${formatPlaces(job.locations, job.is_remote)}. Apply on the employer's own careers page.`,
  };
}

export default function JobPage({ params }: PageProps<"/jobs/[id]">) {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pt-6 pb-16">
      <Suspense fallback={<JobSkeleton />}>
        <JobDetails params={params} />
      </Suspense>
    </main>
  );
}

async function JobDetails({ params }: Pick<PageProps<"/jobs/[id]">, "params">) {
  const job = await loadJob((await params).id);
  const why = explainLabel({
    reason: job.label_reason,
    evidence: job.label_evidence,
    salary_min: job.salary_min,
    occupation: job.occupation_title ? { title: job.occupation_title, going_rate: job.going_rate, new_entrant_going_rate: job.new_entrant_going_rate } : null,
    rules: { general_threshold: job.general_threshold ?? 41_700, new_entrant_threshold: job.new_entrant_threshold ?? 33_400 },
  });
  const facts = [
    ["Salary", formatSalary(job.salary_min, job.salary_max)],
    ["Job type", formatJobTypes(job.employment_types, job.contract_months)],
    ["Hours", job.hours_text],
    // What the employer asks of candidates; the visa label judges the job only (founder 2026-11-30).
    ["Asks for", readRequirements(job.description_text, job.min_years_experience).join(", ") || null],
    ["Posted", formatDate(job.posted)],
  ].filter((f): f is [string, string] => !!f[1]);

  return (
    <article className="flex flex-col gap-6">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href="/" />}>Jobs</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage className="line-clamp-1">{job.title}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      <header className="flex max-w-3xl flex-col gap-2">
        <h1 className="text-3xl leading-tight font-bold tracking-tight text-balance sm:text-4xl">{job.title}</h1>
        <p className="text-lg font-medium">{job.employer}</p>
        <p className="text-muted-foreground">{formatPlaces(job.locations, job.is_remote)}</p>
      </header>

      <div className="grid gap-10 lg:grid-cols-[1fr_22rem] lg:items-start">
        {/* On small screens the label and apply button come first; on wide screens they sit beside the ad. */}
        <aside className="flex flex-col gap-5 lg:sticky lg:top-20 lg:order-2">
          <section aria-labelledby="why-heading" className="flex flex-col gap-3 rounded-lg border bg-card p-5">
            <JobLabel label={job.label} full className="h-7 self-start px-2.5 text-sm" />
            <h2 id="why-heading" className="text-sm font-semibold">
              Why this label
            </h2>
            <p className="text-sm leading-relaxed">{why.text}</p>
            {why.quote && (
              <blockquote className="border-l-2 border-current pl-3 text-sm leading-relaxed text-muted-foreground italic">“{why.quote}”</blockquote>
            )}
            {job.label === "likely_eligible_new_entrant" && <p className="text-sm leading-relaxed text-muted-foreground">{NEW_ENTRANT_HELP}</p>}
          </section>

          <a href={job.apply_url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ size: "lg", className: "h-11 w-full text-base" })}>
            Apply on {job.employer}&rsquo;s site
            <ExternalLinkIcon data-icon="inline-end" aria-hidden />
          </a>

          {facts.length > 0 && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
              {facts.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
          )}

          <Separator />
          <p className="text-sm leading-relaxed text-muted-foreground">
            {job.legal_name}
            {job.town ? ` (${job.town})` : ""} holds a Home Office sponsor licence. This ad comes from its careers page on {SYSTEM_NAMES[job.system] ?? job.system}.
          </p>
          <Alert>
            <AlertTitle>A guide, not immigration advice</AlertTitle>
            <AlertDescription>Labels are worked out from the ad and the Home Office rules. Check sponsorship with the employer before you rely on it.</AlertDescription>
          </Alert>
        </aside>

        <section aria-label="Job description" className="min-w-0 lg:order-1">
          <div className="job-description" dangerouslySetInnerHTML={{ __html: sanitizeDescription(job.description_html) }} />
        </section>
      </div>
    </article>
  );
}

function JobSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <Skeleton className="h-5 w-40" />
      <div className="flex flex-col gap-3">
        <Skeleton className="h-10 w-3/4" />
        <Skeleton className="h-6 w-48" />
      </div>
      <div className="grid gap-10 lg:grid-cols-[1fr_22rem]">
        <div className="flex flex-col gap-3">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-4 w-full" />
          ))}
        </div>
        <Skeleton className="h-64 w-full" />
      </div>
    </div>
  );
}
