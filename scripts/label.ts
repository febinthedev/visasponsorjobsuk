// Labels collected jobs (blueprint step 4) with the active rule set. Collection runs this too, after
// each 6-hourly read; run it by hand to review labels or after a rules import.
//
//   npm run label                    dry run: label every live job in memory, report, write nothing
//   npm run label -- --apply         label the jobs that need it (new, edited, or older rule set)
//   npm run label -- --apply --all   relabel every live job (after changing the labeller's code)
//   options: --samples=5 (example jobs shown per label in the dry run)
import { isNull, eq } from "drizzle-orm";
import { db } from "@/db";
import { jobs, sponsors } from "@/db/schema";
import { labelJob } from "@/lib/label/label-job";
import { labelJobs, loadLabelContext } from "@/lib/label/store";

const apply = process.argv.includes("--apply");
const samples = Number(process.argv.find((a) => a.startsWith("--samples="))?.split("=")[1] ?? "5");

async function main(): Promise<number> {
  const ctx = await loadLabelContext();
  console.log(`Labelling with rule set ${ctx.version} — ${apply ? "APPLY" : "dry run"}`);

  if (apply) {
    const stats = await labelJobs(db, ctx, new Date(), { all: process.argv.includes("--all") });
    console.log(stats);
    return 0;
  }

  const rows = await db
    .select({ id: jobs.id, title: jobs.title, description_text: jobs.description_text, listed_salary: jobs.listed_salary, rating: sponsors.rating, routes: sponsors.routes, employer: sponsors.name })
    .from(jobs)
    .innerJoin(sponsors, eq(sponsors.id, jobs.sponsor_id))
    .where(isNull(jobs.closed_at));
  const byLabel: Record<string, number> = {};
  const byReason: Record<string, number> = {};
  const examples: Record<string, string[]> = {};
  for (const r of rows) {
    const f = labelJob(r, r, ctx);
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
    console.error(`FAILED: ${err instanceof Error ? err.message : err}`);
    process.exitCode = 1;
  })
  .finally(() => db.$client.end({ timeout: 10 }));
