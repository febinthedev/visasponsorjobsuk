// The message sent to the founder after each GitHub Actions run (founder 2026-11-30): how it went,
// the main numbers from the `runs` table, and a link to the run's log.
import { escapeHtml } from "./send";

/* eslint-disable @typescript-eslint/no-explicit-any -- run stats are free-form JSON per kind */
export type RecordedRun = { kind: string; status: string; error: string | null; stats: Record<string, any> };
export type ReportInput = {
  workflow: string; // the workflow's name, e.g. "Job collection"
  outcome: "success" | "failure" | "cancelled"; // GitHub's job status
  url: string; // link to the run on GitHub
  run: RecordedRun | null; // the run the script recorded, or null if it never got that far
  live?: Record<string, number>; // live jobs per label, for collection runs
};

const n = (x: unknown) => (typeof x === "number" ? x.toLocaleString("en-GB") : "?");
const LABELS: [string, string][] = [
  ["sponsorship_offered", "Sponsorship offered"],
  ["open_to_all", "Open to all"],
];
const byLabel = (counts: Record<string, number> = {}) => LABELS.map(([k, name]) => `${n(counts[k] ?? 0)} ${name}`).join(", ");
const usd = (x: unknown) => (typeof x === "number" ? `$${x.toFixed(2)}` : "?");
const channelLine = (ch: any) => (!ch ? "not set up" : `${n(ch.posted)} posted, ${n(ch.waiting)} waiting${ch.error ? `, ⚠️ ${escapeHtml(ch.error)}` : ""}`);

function details(run: RecordedRun, live?: Record<string, number>): string[] {
  const s = run.stats;
  if (run.kind === "jobs") {
    return [
      `Boards: ${n(s.read)} of ${n(s.boards)} read, ${n(s.errors)} errors`,
      `Jobs: ${n(s.added)} added, ${n(s.updated)} updated, ${n(s.closed)} closed`,
      `Labelled: ${byLabel(s.labels?.by_label)}`,
      `Channel: ${channelLine(s.channel)}`,
      ...(live ? [`Live now: ${byLabel(live)}`] : []),
    ];
  }
  if (run.kind === "register") return [`Register: ${n(s.employers)} employers, ${n(s.new)} new, ${n(s.removed)} removed, ${n(s.agencies)} agencies`];
  if (run.kind === "discovery") return [`Boards checked: ${n(s.checks)}, new boards found: ${n(s.matched)}`];
  if (run.kind === "checks") {
    const a = s.answers ?? {};
    return [
      `Answers: ${n(a.offered)} offered, ${n(a.not_offered)} not offered, ${n(a.unclear)} unclear, ${n(a.failed)} failed`,
      `Sent: ${n(s.sent?.haiku)} to Haiku, ${n(s.sent?.sonnet)} to Sonnet; ${n(s.still_waiting)} still waiting`,
      `Relabelled: ${byLabel(s.by_label)}`,
      `Channel: ${channelLine(s.channel)}`,
      `Cost: ${usd(s.cost)} this run, ${usd(s.month_cost)} this month`,
      ...(s.budget_hit ? ["⚠️ Monthly budget reached: nothing new sent"] : []),
      ...(s.cap_hit ? ["⚠️ Per-run cap reached: the rest goes in the next run"] : []),
    ];
  }
  return [];
}

const withdrawnOf = (run: RecordedRun, reason: "lost" | "closed"): any[] =>
  run.kind === "checks" && Array.isArray(run.stats.withdrawn) ? run.stats.withdrawn.filter((w: any) => (w.reason === "closed") === (reason === "closed")) : [];

// Posts of closed jobs: about 230 a day, so they're counted, not listed (founder 2026-12-18).
function closedLine(run: RecordedRun): string[] {
  const list = withdrawnOf(run, "closed");
  if (!list.length) return [];
  const count = (outcomes: string[]) => list.filter((w) => outcomes.includes(w.outcome)).length;
  const done = count(["deleted", "edited", "gone"]);
  const failed = list.filter((w) => w.outcome === "failed");
  const needYou = count(["needs_you"]);
  return [
    [
      `Closed jobs: ${n(done)} ${done === 1 ? "post" : "posts"} taken down`,
      ...(failed.length ? [`⚠️ ${n(failed.length)} failed, will retry: ${escapeHtml(String(failed[0].error))}`] : []),
      ...(needYou ? [`⚠️ ${n(needYou)} to delete by hand (message ID unknown)`] : []),
    ].join("; "),
  ];
}

// Posts of jobs that lost Sponsorship offered, and what happened to each (design 2026-12-08 §7).
// Shown even when the run failed, so the founder always hears about posts that need them.
function lostLines(run: RecordedRun): string[] {
  const list = withdrawnOf(run, "lost");
  const outcome = (w: any) =>
    w.outcome === "deleted"
      ? "post deleted"
      : w.outcome === "edited"
        ? "post edited"
        : w.outcome === "gone"
          ? "post already gone"
          : w.outcome === "needs_you"
            ? "⚠️ delete it by hand (message ID unknown)"
            : `⚠️ edit failed, will retry: ${escapeHtml(String(w.error))}`;
  return list.length ? ["Lost Sponsorship offered:", ...list.map((w) => `• ${escapeHtml(w.title)}, ${escapeHtml(w.employer)}: ${outcome(w)}`)] : [];
}

// A quiet check sends nothing: one that only follows a collection has nothing to add (design 2026-12-08 §9).
// Every other workflow, and any failure, is always reported.
export function shouldReport({ outcome, run }: ReportInput): boolean {
  if (outcome !== "success" || !run || run.status === "failed" || run.kind !== "checks") return true;
  const s = run.stats;
  const answers = Object.values<number>(s.answers ?? {}).reduce((sum, x) => sum + x, 0);
  // Closed jobs' posts come down every run: only a problem with one is news.
  const withdrawn = Array.isArray(s.withdrawn) && s.withdrawn.some((w: any) => w.reason !== "closed" || w.outcome === "failed" || w.outcome === "needs_you");
  return answers > 0 || s.relabelled > 0 || withdrawn || s.channel?.posted > 0 || !!s.channel?.error || !!s.budget_hit || !!s.cap_hit;
}

export function runReport({ workflow, outcome, url, run, live }: ReportInput): string {
  const failed = outcome === "failure" || run?.status === "failed";
  const minutes = typeof run?.stats?.minutes === "number" ? ` in ${run.stats.minutes} min` : "";
  const head =
    outcome === "cancelled"
      ? `⚠️ <b>${workflow}</b> was cancelled (time limit or stopped by hand)`
      : failed
        ? `❌ <b>${workflow}</b> failed`
        : `✅ <b>${workflow}</b> succeeded${minutes}`;
  const body = run
    ? [...(run.error ? [`Error: ${escapeHtml(run.error)}`] : []), ...(failed ? [] : details(run, live)), ...closedLine(run), ...lostLines(run)]
    : ["No run was recorded: it stopped before the script started. Check the log."];
  return [head, ...body, `<a href="${url}">View the run</a>`].join("\n");
}
