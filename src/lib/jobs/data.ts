// Cached reads for the public pages. Jobs change at most every 6 hours (collection), so results
// are cached for an hour; the "jobs" tag lets a future collection step refresh them on demand.
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import type { Filters } from "./filters";
import { categoryCounts, getJob, labelCounts, recentJobIds, searchJobs, sourceCounts } from "./queries";

export async function getSearchResults(f: Filters) {
  "use cache";
  cacheLife("hours");
  cacheTag("jobs");
  const [results, labels, categories, sources] = await Promise.all([searchJobs(db, f), labelCounts(db, f), categoryCounts(db, f), sourceCounts(db, f)]);
  return { ...results, labels, categories, sources };
}

export async function getJobById(id: number) {
  "use cache";
  cacheLife("hours");
  cacheTag("jobs");
  return getJob(db, id);
}

export async function getRecentJobIds(n: number) {
  "use cache";
  cacheLife("hours");
  cacheTag("jobs");
  return recentJobIds(db, n);
}
