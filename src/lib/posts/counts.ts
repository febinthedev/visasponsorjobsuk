// The numbers on the slides (design §3). They count every job on the channel, not only the ones
// that suit a slide.
import { inField, type FieldKey } from "./fields";
import { normPlace } from "@/lib/uk/normalise";
import { sameTown, townsOf } from "./places";
import type { Candidate } from "./types";

export const inTown = (job: Candidate, town: string) => townsOf(job.locations).some((t) => sameTown(t, town));

// The towns the jobs name, most jobs first, each under its commonest spelling.
export function byTown(jobs: Candidate[]): { name: string; jobs: Candidate[] }[] {
  type Group = { jobs: Candidate[]; spellings: Map<string, number> };
  const groups = new Map<string, Group>();
  for (const job of jobs) {
    for (const town of townsOf(job.locations)) {
      const key = normPlace(town);
      const group: Group = groups.get(key) ?? { jobs: [], spellings: new Map() };
      groups.set(key, group);
      group.jobs.push(job);
      group.spellings.set(town, (group.spellings.get(town) ?? 0) + 1);
    }
  }
  return [...groups.values()]
    .map(({ jobs, spellings }) => ({ name: [...spellings].sort((a, b) => b[1] - a[1])[0][0], jobs }))
    .sort((a, b) => b.jobs.length - a.jobs.length || a.name.localeCompare(b.name));
}

const londonDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", dateStyle: "short" }); // 2026-12-16

export function weekly(candidates: Candidate[], now: Date) {
  const to = londonDay.format(now);
  const from = new Date(Date.parse(to) - 6 * 86_400_000).toISOString().slice(0, 10);
  const jobs = candidates.filter((j) => {
    const day = londonDay.format(j.posted);
    return day >= from && day <= to;
  });
  return { jobs, towns: byTown(jobs).map((t) => ({ name: t.name, n: t.jobs.length })), from, to };
}

export const moreOnChannel = (candidates: Candidate[], field: FieldKey, place: string | null, shown: number[]) =>
  candidates.filter((j) => !shown.includes(j.id) && inField(j, field) && (!place || inTown(j, place))).length;
