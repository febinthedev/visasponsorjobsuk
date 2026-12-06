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
import { explainLabel, LABEL_INFO } from "@/lib/jobs/labels";
import type { JobDetail } from "@/lib/jobs/queries";

const SYSTEM_NAMES: Record<string, string> = { greenhouse: "Greenhouse", lever: "Lever", ashby: "Ashby", smartrecruiters: "SmartRecruiters", workable: "Workable", recruitee: "Recruitee", teamtailor: "Teamtailor" };
// Public job sites whose ads we reuse under the Open Government Licence, which asks for a credit.
const JOB_SITES: Record<string, string> = { nhs_jobs: "NHS Jobs", teaching_vacancies: "Teaching Vacancies" };
const jobSite = (job: JobDetail): string | undefined => JOB_SITES[job.system];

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
    description: `${LABEL_INFO[job.label].name}. ${job.title} at ${job.employer}, ${formatPlaces(job.locations, job.is_remote)}. Apply on ${jobSite(job) ?? "the employer's own careers page"}.`,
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

// Key facts only, with a link to the employer's own ad for the rest (founder 2026-12-03).
async function JobDetails({ params }: Pick<PageProps<"/jobs/[id]">, "params">) {
  const job = await loadJob((await params).id);
  const why = explainLabel({ reason: job.label_reason, evidence: job.label_evidence });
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

      <div className="flex max-w-xl flex-col gap-5">
        <section aria-labelledby="why-heading" className="flex flex-col gap-3 rounded-lg border bg-card p-5">
          <JobLabel label={job.label} full className="h-7 self-start px-2.5 text-sm" />
          <h2 id="why-heading" className="text-sm font-semibold">
            Why this label
          </h2>
          <p className="text-sm leading-relaxed">{why.text}</p>
          {why.quote && (
            <blockquote className="border-l-2 border-current pl-3 text-sm leading-relaxed text-muted-foreground italic">“{why.quote}”</blockquote>
          )}
        </section>

        <a href={job.apply_url} target="_blank" rel="noopener noreferrer" className={buttonVariants({ size: "lg", className: "h-11 w-full text-base" })}>
          Apply on {jobSite(job) ?? `${job.employer}’s site`}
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
          {job.town ? ` (${job.town})` : ""} holds a Home Office sponsor licence. The full job description is on{" "}
          {jobSite(job) ?? `its careers page on ${SYSTEM_NAMES[job.system] ?? job.system}`}.
          {jobSite(job) && (
            <>
              {" "}
              Contains public sector information licensed under the{" "}
              <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/" className="underline underline-offset-2">
                Open Government Licence v3.0
              </a>
              .
            </>
          )}
        </p>
        <Alert>
          <AlertTitle>A guide, not immigration advice</AlertTitle>
          <AlertDescription>Labels are worked out from what the ad says. Check sponsorship with the employer before you rely on it.</AlertDescription>
        </Alert>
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
      <Skeleton className="h-64 w-full max-w-xl" />
    </div>
  );
}
