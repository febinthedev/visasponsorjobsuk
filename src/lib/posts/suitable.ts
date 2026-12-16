// Whether a job can go in a post (design §6). The caller has already checked that it's live,
// Sponsorship offered and on the Telegram channel.
import { townsOf } from "./places";
import type { Candidate } from "./types";

export function isSuitable(job: Candidate): boolean {
  const { salary_min: min, salary_max: max, employment_types: types } = job;
  return (
    !job.used &&
    job.title.length <= 70 &&
    !/\bbank\b/i.test(job.title) &&
    // Misread pay: a GP's "£11,399" per session, or "£90,00 to £110,000" read as £9,000.
    min !== null && max !== null && min >= 15_000 && max <= 2 * min &&
    !types.includes("zero_hours") &&
    (types.includes("full_time") || !types.includes("part_time")) &&
    townsOf(job.locations).length > 0
  );
}
