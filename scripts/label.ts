// Labels collected jobs (blueprint step 4). Collection runs this too, after each 6-hourly read; run
// it by hand to review labels.
//
//   npm run label                    dry run: label every live job in memory, report, write nothing
//   npm run label -- --apply         label the jobs that need it (new, edited, or older labeller version)
//   npm run label -- --apply --all   relabel every live job
//   options: --samples=5 (example jobs shown per label in the dry run)
import { isNull, eq } from "drizzle-orm";
import { db } from "@/db";
import { errorText } from "@/lib/error-text";
import { job_sources, jobs, sponsors } from "@/db/schema";
import { checkForJob } from "@/lib/label/ai-check";
import { storedAnswers } from "@/lib/label/ai-store";
import { LABELLER_VERSION, labelJob } from "@/lib/label/label-job";
import { labelJobs } from "@/lib/label/store";

const apply = process.argv.includes("--apply");
const samples = Number(process.argv.find((a) => a.startsWith("--samples="))?.split("=")[1] ?? "5");

async function main(): Promise<number> {
  console.log(`Labelling with labeller version ${LABELLER_VERSION} — ${apply ? "APPLY" : "dry run"}`);

  if (apply) {
    const stats = await labelJobs(db, new Date(), { all: process.argv.includes("--all") });
    console.log(stats);
    return 0;
  }

  const rows = await db
    .select({ id: jobs.id, title: jobs.title, description_text: jobs.description_text, listed_salary: jobs.listed_salary, system: job_sources.system, rating: sponsors.rating, employer: sponsors.name })
    .from(jobs)
    .innerJoin(sponsors, eq(sponsors.id, jobs.sponsor_id))
    .innerJoin(job_sources, eq(job_sources.id, jobs.source_id))
    .where(isNull(jobs.closed_at));
  // The AI check's stored answers, as `labelJobs` uses them; without one a job shows as waiting.
  const answers = await storedAnswers(db, [...new Set(rows.map((r) => checkForJob(r, r)?.hash).filter((h): h is string => !!h))]);
  const byLabel: Record<string, number> = {};
  const byReason: Record<string, number> = {};
  const examples: Record<string, string[]> = {};
  for (const r of rows) {
    const f = labelJob(r, r, (h) => answers.get(h) ?? null);
    byLabel[f.label] = (byLabel[f.label] ?? 0) + 1;
    byReason[f.label_reason] = (byReason[f.label_reason] ?? 0) + 1;
    const list = (examples[f.label] ??= []);
    if (list.length < samples && r.id % 7 === 0) list.push(`#${r.id} ${r.title} @ ${r.employer} — ${f.label_reason}: ${(f.label_evidence ?? "").slice(0, 110)}`);
  }
  console.log(`${rows.length} live jobs`);
  console.table(byLabel);
  console.table(Object.fromEntries(Object.entries(byReason).sort((a, b) => b[1] - a[1])));
  for (const [label, list] of Object.entries(examples)) console.log(`\n${label}:\n  ${list.join("\n  ")}`);
  return 0;
}

main()
  .then((code) => (process.exitCode = code))
  .catch((err) => {
    console.error(`FAILED: ${errorText(err)}`);
    process.exitCode = 1;
  })
  .finally(() => db.$client.end({ timeout: 10 }));
