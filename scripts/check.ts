// The AI sponsorship check, four times a day (design 2026-12-08 §9). Brings labels up to date, sends ads the
// rules can't settle to Claude in batches (src/lib/label/ai-run.ts), relabels the jobs whose answers
// arrived, then withdraws channel posts of jobs that lost Sponsorship offered and posts new Sponsorship
// offered jobs. The channel steps run even when the AI part fails. The AI part needs ANTHROPIC_API_KEY;
// the channel steps need TELEGRAM_BOT_TOKEN and TELEGRAM_CHANNEL_ID.
//
//   npm run check                    dry run: what would be sent, and which posts would be withdrawn; no AI calls, writes nothing
//   npm run check -- --apply         run the check
//   options: --max=1500 (requests this run), --wait=30 (stop waiting for batches this many minutes after the start)
import { and, eq, inArray, isNotNull, isNull, ne } from "drizzle-orm";
import { db } from "@/db";
import { job_sources, jobs, runs, sponsors, sponsorship_checks } from "@/db/schema";
import { errorText } from "@/lib/error-text";
import { CHECK_VERSION, checkForJob, type Stage } from "@/lib/label/ai-check";
import { anthropicBatches } from "@/lib/label/ai-client";
import { emptyStats, RUN_CAP, runCheck, type CheckStats } from "@/lib/label/ai-run";
import { monthCost, storedAnswers, waitingCount } from "@/lib/label/ai-store";
import { labelJob } from "@/lib/label/label-job";
import { labelJobs } from "@/lib/label/store";
import { postNewJobs } from "@/lib/telegram/channel";
import { deleteTelegram, editTelegram, sendTelegram } from "@/lib/telegram/send";
import { withdrawLostPosts, type Withdrawn } from "@/lib/telegram/withdraw";

const arg = (name: string, fallback: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;
const apply = process.argv.includes("--apply");
const max = Number(arg("max", String(RUN_CAP)));
const wait = Number(arg("wait", "30"));
// Posting stops this long after the start, inside the workflow's 45-minute limit; the rest wait for the next run.
const POST_MINUTES = 40;

type Stats = CheckStats & {
  minutes?: number;
  withdrawn: Withdrawn[];
  channel: { posted: number; waiting: number | null; error: string | null } | null;
};

async function applyCheck(): Promise<number> {
  const startedAt = new Date();
  const [run] = await db.insert(runs).values({ kind: "checks", started_at: startedAt }).returning({ id: runs.id });
  const stats: Stats = { ...emptyStats(), withdrawn: [], channel: null };
  const errors: string[] = [];

  try {
    // Jobs labelled by an older labeller version first, so every job's text fingerprint is current.
    await labelJobs(db, new Date());
    if (!process.env.ANTHROPIC_API_KEY) throw new Error("ANTHROPIC_API_KEY is not set");
    // Counted from the start: a slow catch-up above (every job, after a labeller version change) only
    // shortens the wait, so the run stays inside the workflow's time limit.
    await runCheck(db, anthropicBatches(), new Date(), stats, { cap: max, waitMs: Math.max(0, startedAt.getTime() + wait * 60_000 - Date.now()) });
  } catch (e) {
    errors.push(errorText(e));
  }

  // A problem above never stops the channel steps: lost labels must still come off the channel.
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHANNEL_ID: chatId } = process.env;
  if (token && chatId) {
    try {
      stats.withdrawn = await withdrawLostPosts(
        db,
        { remove: (messageId) => deleteTelegram({ token, chatId, messageId }), edit: (messageId, html) => editTelegram({ token, chatId, messageId, html }) },
        new Date(),
      );
    } catch (e) {
      errors.push(`withdrawing posts: ${errorText(e)}`);
    }
    stats.channel = await postNewJobs(db, (html) => sendTelegram({ token, chatId, html }), new Date(), { deadline: startedAt.getTime() + POST_MINUTES * 60_000 }).catch((e) => ({
      posted: 0,
      waiting: null,
      error: errorText(e),
    }));
  }

  stats.minutes = Number(((Date.now() - startedAt.getTime()) / 60_000).toFixed(1));
  console.log(stats);
  const error = errors.join("; ") || null;
  if (error) console.error(`FAILED: ${error}`);
  await db.update(runs).set({ status: error ? "failed" : "succeeded", stats, error, finished_at: new Date() }).where(eq(runs.id, run.id));
  return error ? 1 : 0;
}

const main = () => (apply ? applyCheck() : dryRun());

// Read-only: counts what a run would send and which channel posts would come off. No AI calls.
async function dryRun(): Promise<number> {
  const live = await db
    .select({
      id: jobs.id,
      title: jobs.title,
      description_text: jobs.description_text,
      listed_salary: jobs.listed_salary,
      system: job_sources.system,
      rating: sponsors.rating,
      posted_at: jobs.channel_posted_at,
      withdrawn_at: jobs.channel_withdrawn_at,
    })
    .from(jobs)
    .innerJoin(sponsors, eq(sponsors.id, jobs.sponsor_id))
    .innerJoin(job_sources, eq(job_sources.id, jobs.source_id))
    .where(isNull(jobs.closed_at));

  const checks = new Map(live.map((j) => [j.id, checkForJob(j, j)]));
  const hashes = [...new Set([...checks.values()].filter((c) => c).map((c) => c!.hash))];
  const answers = await storedAnswers(db, hashes);
  const started = new Set(
    hashes.length
      ? (await db.select({ hash: sponsorship_checks.text_hash }).from(sponsorship_checks).where(and(eq(sponsorship_checks.check_version, CHECK_VERSION), inArray(sponsorship_checks.text_hash, hashes)))).map((r) => r.hash)
      : [],
  );

  // Each text once, by the model that reads it first.
  const toSend: Record<Stage, Set<string>> = { haiku: new Set(), sonnet: new Set() };
  // Posted jobs, as this labeller version and the stored answers would label them.
  let loseNow = 0;
  let reread = 0;
  for (const j of live) {
    const c = checks.get(j.id);
    if (c && !started.has(c.hash)) toSend[c.first].add(c.hash);
    if (!j.posted_at || j.withdrawn_at) continue;
    const f = labelJob(j, j, (h) => answers.get(h) ?? null);
    if (f.label_reason === "awaiting_check") reread++;
    else if (f.label !== "sponsorship_offered") loseNow++;
  }
  // Closed jobs keep their label: those that already lost it come off too.
  const closedLost = await db.$count(
    jobs,
    and(isNotNull(jobs.closed_at), isNotNull(jobs.channel_posted_at), isNull(jobs.channel_withdrawn_at), ne(jobs.label, "sponsorship_offered"), ne(jobs.label_reason, "awaiting_check")),
  );

  console.log(`Sponsorship check (check version ${CHECK_VERSION}) — dry run`);
  console.log(`  texts to check: ${toSend.haiku.size + toSend.sonnet.size} (${toSend.haiku.size} to Haiku first, ${toSend.sonnet.size} straight to Sonnet)`);
  console.log(`  checks already waiting: ${await waitingCount(db)}`);
  console.log(`  this month's cost so far: $${(await monthCost(db, new Date())).toFixed(2)}`);
  console.log(`  channel posts that come off straight away: ${loseNow + closedLost}`);
  console.log(`  channel posts whose job the check re-reads first (they come off if the answer isn't "offered"): ${reread}`);
  return 0;
}

main()
  .then((code) => (process.exitCode = code))
  .catch((err) => {
    console.error(`FAILED: ${errorText(err)}`);
    process.exitCode = 1;
  })
  .finally(() => db.$client.end({ timeout: 10 }));
