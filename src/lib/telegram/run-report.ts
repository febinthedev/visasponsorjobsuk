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
  ["likely_eligible", "Likely eligible"],
  ["likely_eligible_new_entrant", "New entrants"],
  ["open_to_all", "Open to all"],
];
const byLabel = (counts: Record<string, number> = {}) => LABELS.map(([k, name]) => `${n(counts[k] ?? 0)} ${name}`).join(", ");

function details(run: RecordedRun, live?: Record<string, number>): string[] {
  const s = run.stats;
  if (run.kind === "jobs") {
    const ch = s.channel;
    const channel = !ch ? "not set up" : `${n(ch.posted)} posted, ${n(ch.waiting)} waiting${ch.error ? `, ⚠️ ${escapeHtml(ch.error)}` : ""}`;
    return [
      `Boards: ${n(s.read)} of ${n(s.boards)} read, ${n(s.errors)} errors`,
      `Jobs: ${n(s.added)} added, ${n(s.updated)} updated, ${n(s.closed)} closed`,
      `Labelled: ${byLabel(s.labels?.by_label)}`,
      `Channel: ${channel}`,
      ...(live ? [`Live now: ${byLabel(live)}`] : []),
    ];
  }
  if (run.kind === "register") return [`Register: ${n(s.employers)} employers, ${n(s.new)} new, ${n(s.removed)} removed, ${n(s.agencies)} agencies`];
  if (run.kind === "discovery") return [`Boards checked: ${n(s.checks)}, new boards found: ${n(s.matched)}`];
  return [];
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
    ? [...(run.error ? [`Error: ${escapeHtml(run.error)}`] : []), ...(failed ? [] : details(run, live))]
    : ["No run was recorded: it stopped before the script started. Check the log."];
  return [head, ...body, `<a href="${url}">View the run</a>`].join("\n");
}
