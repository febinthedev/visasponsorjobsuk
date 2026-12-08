// Sends the founder a Telegram report at the end of each GitHub Actions workflow (founder
// 2026-11-30). Runs as the workflow's last step, even when an earlier step failed:
//
//   npm run notify -- --kind=jobs --outcome=success --since=2026-11-30T12:30:00Z
//   kind: the `runs` kind the workflow records (jobs, register, discovery, checks)
//   outcome: GitHub's job status (success, failure, cancelled)
//   since: when the workflow started, so an older run is never reported as this one
//
// Needs TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID; without them it does nothing. A failed report
// shows as a warning in the log but never fails the workflow. A successful hourly sponsorship check
// where nothing happened sends nothing (design 2026-12-08 §9).
import { and, desc, eq, gte, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { jobs, runs } from "@/db/schema";
import { runReport, shouldReport, type RecordedRun, type ReportInput } from "@/lib/telegram/run-report";
import { sendTelegram } from "@/lib/telegram/send";

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? "";

async function main() {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: chatId, GITHUB_WORKFLOW, GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env;
  if (!token || !chatId) return console.log("Telegram isn't set up: no report sent.");

  const kind = arg("kind");
  const outcome = (["success", "failure", "cancelled"].includes(arg("outcome")) ? arg("outcome") : "failure") as ReportInput["outcome"];
  const since = new Date(arg("since") || Date.now() - 6 * 3_600_000);

  let run: RecordedRun | null = null;
  let live: Record<string, number> | undefined;
  try {
    const [r] = await db.select().from(runs).where(and(eq(runs.kind, kind), gte(runs.started_at, since))).orderBy(desc(runs.started_at)).limit(1);
    run = r ? { kind: r.kind, status: r.status, error: r.error, stats: r.stats as RecordedRun["stats"] } : null;
    if (kind === "jobs") {
      const rows = await db.select({ label: jobs.label, n: sql<number>`count(*)`.mapWith(Number) }).from(jobs).where(isNull(jobs.closed_at)).groupBy(jobs.label);
      live = Object.fromEntries(rows.filter((x) => x.label).map((x) => [x.label, x.n]));
    }
  } catch (e) {
    console.log(`Couldn't read the run from the database: ${(e as Error).message}`);
  }

  const input: ReportInput = {
    workflow: GITHUB_WORKFLOW ?? kind,
    outcome,
    url: `${GITHUB_SERVER_URL ?? "https://github.com"}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}`,
    run,
    live,
  };
  if (!shouldReport(input)) return console.log("Nothing happened: no report sent.");
  await sendTelegram({ token, chatId, html: runReport(input) });
  console.log("Report sent.");
}

main()
  .catch((e) => console.log(`::warning::Telegram report not sent: ${(e as Error).message}`))
  .finally(() => db.$client.end({ timeout: 10 }));
