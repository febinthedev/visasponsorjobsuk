// Read-only queries for the public job pages. Only live (not closed), labelled and recent jobs are
// ever shown (blueprint: unlabelled jobs are hidden everywhere). Employers are shown by the brand name
// their careers board uses ("Airbnb"), with the register's legal name on the job page.
import { and, desc, eq, inArray, isNotNull, isNull, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { discovery_checks, job_sources, jobs, sponsors } from "@/db/schema";
import type { Filters, Label } from "./filters";

export type Db = typeof db | Parameters<Parameters<typeof db.transaction>[0]>[0];

export const PAGE_SIZE = 25;
export const brand = sql<string>`coalesce(${discovery_checks.company_name}, ${sponsors.name})`;
// Where the job is advertised (see SOURCES in filters.ts).
const source = sql<string>`case ${job_sources.system} when 'nhs_jobs' then 'nhs' when 'teaching_vacancies' then 'schools' else 'employers' end`;
export const newest = sql`coalesce(${jobs.posted_at}, ${jobs.first_seen_at})`;
// Ads posted more than 3 months ago are hidden, not deleted (founder 2026-12-03).
export const recent = (now = new Date()) => sql`${newest} >= ${now.toISOString()}::timestamptz - interval '3 months'`;
const listed = () => [isNull(jobs.closed_at), isNotNull(jobs.label), recent()];
const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

// The WHERE clause for a search; `skip` leaves one filter out (for counting that filter's options).
type Skip = "labels" | "category" | "source";
function where(f: Filters, skip?: Skip): SQL {
  const c: SQL[] = listed();
  if (f.q) c.push(sql`(${jobs.search_vector} || to_tsvector('english', ${brand})) @@ websearch_to_tsquery('english', ${f.q})`);
  if (f.location) c.push(sql`array_to_string(${jobs.locations}, ' ') ilike ${`%${escapeLike(f.location)}%`}`);
  if (f.labels.length && skip !== "labels") c.push(inArray(jobs.label, f.labels));
  if (f.category && skip !== "category") c.push(eq(jobs.category, f.category));
  if (f.source && skip !== "source") c.push(sql`${source} = ${f.source}`);
  if (f.salary) c.push(sql`${jobs.salary_min} >= ${f.salary}`);
  if (f.remote) c.push(eq(jobs.is_remote, true));
  return and(...c)!;
}

export const fromJobs = (conn: Db, fields: Parameters<Db["select"]>[0]) =>
  conn
    .select(fields)
    .from(jobs)
    .innerJoin(sponsors, eq(sponsors.id, jobs.sponsor_id))
    .innerJoin(job_sources, eq(job_sources.id, jobs.source_id))
    .leftJoin(discovery_checks, and(eq(discovery_checks.system, job_sources.system), eq(discovery_checks.board_key, job_sources.board_key)));

export type JobListItem = {
  id: number;
  title: string;
  employer: string;
  locations: string[];
  is_remote: boolean;
  salary_min: number | null;
  salary_max: number | null;
  label: Label;
  posted: Date;
};

export async function searchJobs(conn: Db, f: Filters, pageSize = PAGE_SIZE): Promise<{ jobs: JobListItem[]; total: number }> {
  const rows = await fromJobs(conn, {
    id: jobs.id,
    title: jobs.title,
    employer: brand,
    locations: jobs.locations,
    is_remote: jobs.is_remote,
    salary_min: jobs.salary_min,
    salary_max: jobs.salary_max,
    label: jobs.label,
    posted: sql<Date>`${newest}`.mapWith((v) => new Date(v)),
    total: sql<number>`count(*) over ()`.mapWith(Number),
  })
    .where(where(f))
    .orderBy(desc(newest), desc(jobs.id))
    .limit(pageSize)
    .offset((f.page - 1) * pageSize);
  const list = rows as (JobListItem & { total: number })[];
  // Each row also carries the overall total (count over the whole search), read from the first row.
  return { jobs: list, total: list[0]?.total ?? (f.page > 1 ? await countJobs(conn, f) : 0) };
}

async function countJobs(conn: Db, f: Filters): Promise<number> {
  const [r] = await fromJobs(conn, { n: sql<number>`count(*)`.mapWith(Number) }).where(where(f));
  return (r as { n: number }).n;
}

// Jobs per label (or category, or source) for the current search, ignoring that filter itself, so each option
// shows how many jobs choosing it would give.
async function countBy(conn: Db, f: Filters, col: typeof jobs.label | typeof jobs.category | typeof source, skip: Skip) {
  const rows = (await fromJobs(conn, { key: col, n: sql<number>`count(*)`.mapWith(Number) })
    .where(where(f, skip))
    .groupBy(col)) as { key: string | null; n: number }[];
  return Object.fromEntries(rows.filter((r) => r.key).map((r) => [r.key, r.n])) as Record<string, number>;
}
export const labelCounts = (conn: Db, f: Filters) => countBy(conn, f, jobs.label, "labels");
export const categoryCounts = (conn: Db, f: Filters) => countBy(conn, f, jobs.category, "category");
export const sourceCounts = (conn: Db, f: Filters) => countBy(conn, f, source, "source");

export async function getJob(conn: Db, id: number) {
  const [row] = await fromJobs(conn, {
    id: jobs.id,
    title: jobs.title,
    employer: brand,
    legal_name: sponsors.name,
    town: sponsors.town,
    system: job_sources.system,
    apply_url: jobs.apply_url,
    locations: jobs.locations,
    is_remote: jobs.is_remote,
    category: jobs.category,
    salary_text: jobs.salary_text,
    salary_min: jobs.salary_min,
    salary_max: jobs.salary_max,
    hours_text: jobs.hours_text,
    employment_types: jobs.employment_types,
    contract_months: jobs.contract_months,
    description_text: jobs.description_text,
    min_years_experience: jobs.min_years_experience,
    label: jobs.label,
    label_reason: jobs.label_reason,
    label_evidence: jobs.label_evidence,
    posted: sql<Date>`${newest}`.mapWith((v) => new Date(v)),
  })
    .where(and(eq(jobs.id, id), ...listed()));
  return (row ?? null) as JobDetail | null;
}

export type JobDetail = {
  id: number;
  title: string;
  employer: string;
  legal_name: string;
  town: string | null;
  system: string;
  apply_url: string;
  locations: string[];
  is_remote: boolean;
  category: string | null;
  salary_text: string | null;
  salary_min: number | null;
  salary_max: number | null;
  hours_text: string | null;
  employment_types: string[];
  contract_months: number | null;
  description_text: string; // for what the ad asks of candidates
  min_years_experience: number | null;
  label: Label;
  label_reason: string;
  label_evidence: string | null;
  posted: Date;
};

// The newest jobs, to prerender at build time (Cache Components needs at least one).
export async function recentJobIds(conn: Db, n: number): Promise<number[]> {
  const rows = await conn.select({ id: jobs.id }).from(jobs).where(and(...listed())).orderBy(desc(newest)).limit(n);
  return rows.map((r) => r.id);
}
