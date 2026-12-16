// Turns jobs into what a post shows. The result is copied into the post, so it never changes later.
import { formatSalary } from "@/lib/jobs/format";
import { moreOnChannel, weekly } from "./counts";
import type { FieldKey } from "./fields";
import { byPay } from "./pick";
import { placeLabel } from "./places";
import type { Candidate, NumbersFacts, RoundUpFacts, SlideJob } from "./types";

// "(**) Charge Nurse", "✈️ Relocation support": no emoji, invisible characters, asterisks or leading bullets.
const tidy = (text: string) =>
  text
    .replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Cf}\u{FE0F}*]/gu, "")
    .replace(/\(\s*\)/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s–•-]+/, "")
    .trim();

// Both sources' licences ask for a credit wherever their information is used.
const needsCredit = (jobs: Candidate[]) => jobs.some((j) => j.system === "nhs_jobs" || j.system === "teaching_vacancies");

export function slideJob(job: Candidate): SlideJob {
  const types = job.employment_types;
  return {
    id: job.id,
    title: tidy(job.title),
    employer: tidy(job.employer),
    place: placeLabel(job.locations)!,
    pay: formatSalary(job.salary_min, job.salary_max)!,
    hours: !types.includes("full_time") ? null : types.includes("part_time") ? "Full-time or part-time" : "Full-time",
    label_reason: job.label_reason,
    label_evidence: job.label_evidence && tidy(job.label_evidence),
  };
}

export function roundUpFacts(candidates: Candidate[], jobs: Candidate[], field: FieldKey, place: string | null): RoundUpFacts {
  const more = moreOnChannel(candidates, field, place, jobs.map((j) => j.id));
  return { kind: "round_up", field, place, jobs: byPay(jobs).map(slideJob), total: jobs.length + more, more, credit: needsCredit(jobs) };
}

export function numbersFacts(candidates: Candidate[], now: Date): NumbersFacts {
  const { jobs, towns, from, to } = weekly(candidates, now);
  return { kind: "weekly_numbers", total: jobs.length, towns: towns.slice(0, 5), from, to, credit: needsCredit(jobs) };
}
