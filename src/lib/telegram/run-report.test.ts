import { describe, expect, it } from "vitest";
import { runReport, shouldReport, type ReportInput } from "./run-report";

const url = "https://github.com/owner/repo/actions/runs/1";
// Stats as the real runs record them (two labels since 2026-12-01).
const jobsRun = {
  kind: "jobs",
  status: "succeeded",
  error: null,
  stats: {
    minutes: 6.4, boards: 746, read: 742, errors: 2, added: 4, updated: 1132, closed: 763,
    labels: { by_label: { open_to_all: 1058, sponsorship_offered: 20 } },
    channel: { posted: 3, waiting: 0, error: null },
  },
};
const live = { sponsorship_offered: 213, open_to_all: 7171 };

describe("runReport", () => {
  it("summarises a job collection run", () => {
    expect(runReport({ workflow: "Job collection", outcome: "success", url, run: jobsRun, live })).toBe(
      [
        "✅ <b>Job collection</b> succeeded in 6.4 min",
        "Boards: 742 of 746 read, 2 errors",
        "Jobs: 4 added, 1,132 updated, 763 closed",
        "Labelled: 20 Sponsorship offered, 1,058 Open to all",
        "Channel: 3 posted, 0 waiting",
        "Live now: 213 Sponsorship offered, 7,171 Open to all",
        `<a href="${url}">View the run</a>`,
      ].join("\n"),
    );
  });

  it("shows a channel problem, and says when the channel isn't set up", () => {
    const failed = { ...jobsRun, stats: { ...jobsRun.stats, channel: { posted: 1, waiting: 4, error: "Telegram: Too Many Requests" } } };
    expect(runReport({ workflow: "Job collection", outcome: "success", url, run: failed, live })).toContain("Channel: 1 posted, 4 waiting, ⚠️ Telegram: Too Many Requests");
    const off = { ...jobsRun, stats: { ...jobsRun.stats, channel: null } };
    expect(runReport({ workflow: "Job collection", outcome: "success", url, run: off, live })).toContain("Channel: not set up");
  });

  it("summarises the register sync and discovery", () => {
    const register = { kind: "register", status: "succeeded", error: null, stats: { employers: 127076, new: 3, removed: 1, agencies: 365 } };
    expect(runReport({ workflow: "Sponsor register sync", outcome: "success", url, run: register })).toContain("Register: 127,076 employers, 3 new, 1 removed, 365 agencies");
    const discovery = { kind: "discovery", status: "succeeded", error: null, stats: { minutes: 2.1, checks: 8, matched: 0 } };
    expect(runReport({ workflow: "Job board discovery", outcome: "success", url, run: discovery })).toContain("Boards checked: 8, new boards found: 0");
  });

  it("reports a failure with its error, escaped", () => {
    const run = { kind: "jobs", status: "failed", error: "every board failed <read>", stats: {} };
    const text = runReport({ workflow: "Job collection", outcome: "failure", url, run });
    expect(text).toContain("❌ <b>Job collection</b> failed");
    expect(text).toContain("Error: every board failed &lt;read&gt;");
  });

  it("says when the workflow stopped before the script recorded a run", () => {
    const text = runReport({ workflow: "Job collection", outcome: "failure", url, run: null });
    expect(text).toContain("❌ <b>Job collection</b> failed");
    expect(text).toContain("No run was recorded: it stopped before the script started. Check the log.");
  });

  it("marks a cancelled workflow (e.g. the time limit)", () => {
    expect(runReport({ workflow: "Job board discovery", outcome: "cancelled", url, run: null })).toMatch(/^⚠️ <b>Job board discovery<\/b> was cancelled/);
  });
});

// The AI sponsorship check (design 2026-12-08 §9).
const checksRun = {
  kind: "checks",
  status: "succeeded",
  error: null,
  stats: {
    minutes: 3.2,
    sent: { haiku: 12, sonnet: 5 },
    answers: { offered: 3, not_offered: 10, unclear: 1, failed: 0 },
    relabelled: 14,
    by_label: { sponsorship_offered: 3, open_to_all: 11 },
    still_waiting: 0,
    cost: 0.1234,
    month_cost: 1.8412,
    budget_hit: false,
    cap_hit: false,
    withdrawn: [] as unknown[],
    channel: { posted: 3, waiting: 0, error: null },
  },
};
const withStats = (stats: Record<string, unknown>) => ({ ...checksRun, stats: { ...checksRun.stats, ...stats } });
const withdrawn = [
  { id: 1, title: "Immigration Specialist", employer: "DRW", message_id: 11, outcome: "deleted" },
  { id: 2, title: "Analyst", employer: "Lyra", message_id: 12, outcome: "edited" },
  { id: 3, title: "Engineer", employer: "HR Wallingford", message_id: null, outcome: "needs_you" },
  { id: 4, title: "R&D Lead", employer: "Consumer Edge", message_id: 14, outcome: "failed", error: "Telegram: Too Many Requests" },
  { id: 5, title: "Recruiter", employer: "HRT", message_id: 15, outcome: "gone" },
];
// Posts of closed jobs: about 230 a day, so they're counted, not listed (founder 2026-12-18).
const closed = [
  { id: 6, title: "Staff Nurse", employer: "NHS", message_id: 16, reason: "closed", outcome: "deleted" },
  { id: 7, title: "Midwife", employer: "NHS", message_id: 17, reason: "closed", outcome: "edited" },
  { id: 8, title: "Porter", employer: "NHS", message_id: 18, reason: "closed", outcome: "gone" },
  { id: 9, title: "Cleaner", employer: "NHS", message_id: 19, reason: "closed", outcome: "failed", error: "Telegram: Too <Many> Requests" },
  { id: 10, title: "Cook", employer: "NHS", message_id: null, reason: "closed", outcome: "needs_you" },
];
const closedLine = "Closed jobs: 3 posts taken down; ⚠️ 1 failed, will retry: Telegram: Too &lt;Many&gt; Requests; ⚠️ 1 to delete by hand (message ID unknown)";
const lostLines = [
  "Lost Sponsorship offered:",
  "• Immigration Specialist, DRW: post deleted",
  "• Analyst, Lyra: post edited",
  "• Engineer, HR Wallingford: ⚠️ delete it by hand (message ID unknown)",
  "• R&amp;D Lead, Consumer Edge: ⚠️ edit failed, will retry: Telegram: Too Many Requests",
  "• Recruiter, HRT: post already gone",
].join("\n");

describe("runReport for the sponsorship check", () => {
  it("summarises the answers, requests, labels, channel and cost", () => {
    expect(runReport({ workflow: "Sponsorship check", outcome: "success", url, run: checksRun })).toBe(
      [
        "✅ <b>Sponsorship check</b> succeeded in 3.2 min",
        "Answers: 3 offered, 10 not offered, 1 unclear, 0 failed",
        "Sent: 12 to Haiku, 5 to Sonnet; 0 still waiting",
        "Relabelled: 3 Sponsorship offered, 11 Open to all",
        "Channel: 3 posted, 0 waiting",
        "Cost: $0.12 this run, $1.84 this month",
        `<a href="${url}">View the run</a>`,
      ].join("\n"),
    );
  });

  it("warns when the monthly budget or the per-run cap was reached", () => {
    const text = runReport({ workflow: "Sponsorship check", outcome: "success", url, run: withStats({ budget_hit: true, cap_hit: true }) });
    expect(text).toContain("Cost: $0.12 this run, $1.84 this month\n⚠️ Monthly budget reached: nothing new sent\n⚠️ Per-run cap reached: the rest goes in the next run");
  });

  it("lists the jobs that lost Sponsorship offered and what happened to each post", () => {
    expect(runReport({ workflow: "Sponsorship check", outcome: "success", url, run: withStats({ withdrawn }) })).toContain(`$1.84 this month\n${lostLines}\n<a href`);
  });

  // The founder must hear about posts that need them, even when the AI part failed (design §9).
  it("counts the posts of closed jobs in one line, before the lost ones", () => {
    const text = runReport({ workflow: "Sponsorship check", outcome: "success", url, run: withStats({ withdrawn: [...closed, ...withdrawn] }) });
    expect(text).toContain(`$1.84 this month\n${closedLine}\n${lostLines}\n<a href`);
    expect(text).not.toContain("Staff Nurse");
  });

  it("says how many closed posts were taken down when none failed", () => {
    const one = runReport({ workflow: "Sponsorship check", outcome: "success", url, run: withStats({ withdrawn: closed.slice(0, 1) }) });
    expect(one).toContain("$1.84 this month\nClosed jobs: 1 post taken down\n<a href");
  });

  it("lists them even when the run failed", () => {
    const run = { ...withStats({ withdrawn }), status: "failed", error: "ANTHROPIC_API_KEY is not set" };
    const text = runReport({ workflow: "Sponsorship check", outcome: "failure", url, run });
    expect(text).toContain("❌ <b>Sponsorship check</b> failed\nError: ANTHROPIC_API_KEY is not set\n" + lostLines);
  });
});

// A quiet check sends nothing: one that only follows a collection has nothing to add (design §9).
describe("shouldReport", () => {
  const input = (run: ReportInput["run"], outcome: ReportInput["outcome"] = "success"): ReportInput => ({ workflow: "Sponsorship check", outcome, url, run });
  const quiet = withStats({ answers: { offered: 0, not_offered: 0, unclear: 0, failed: 0 }, relabelled: 0, by_label: {}, channel: { posted: 0, waiting: 0, error: null } });

  it("stays quiet when a check run succeeded and nothing happened", () => {
    expect(shouldReport(input(quiet))).toBe(false);
    expect(shouldReport(input({ ...quiet, stats: { ...quiet.stats, channel: null } }))).toBe(false);
  });

  it("reports when something happened in a check run", () => {
    for (const stats of [
      { answers: { offered: 0, not_offered: 1, unclear: 0, failed: 0 } },
      { relabelled: 1 },
      { withdrawn },
      { channel: { posted: 1, waiting: 0, error: null } },
      { channel: { posted: 0, waiting: 2, error: "Telegram: Too Many Requests" } },
      { budget_hit: true },
      { cap_hit: true },
    ])
      expect(shouldReport(input({ ...quiet, stats: { ...quiet.stats, ...stats } })), JSON.stringify(stats)).toBe(true);
  });

  // Taking down closed jobs' posts happens every run; only a problem with it is news.
  it("stays quiet when the only news is closed jobs' posts taken down", () => {
    expect(shouldReport(input({ ...quiet, stats: { ...quiet.stats, withdrawn: closed.slice(0, 3) } }))).toBe(false);
    expect(shouldReport(input({ ...quiet, stats: { ...quiet.stats, withdrawn: closed.slice(3, 4) } }))).toBe(true);
    expect(shouldReport(input({ ...quiet, stats: { ...quiet.stats, withdrawn: closed.slice(4) } }))).toBe(true);
  });

  it("always reports failures, missing runs and other workflows", () => {
    expect(shouldReport(input(quiet, "failure"))).toBe(true);
    expect(shouldReport(input(quiet, "cancelled"))).toBe(true);
    expect(shouldReport(input({ ...quiet, status: "failed" }))).toBe(true);
    expect(shouldReport(input(null))).toBe(true);
    expect(shouldReport(input({ kind: "register", status: "succeeded", error: null, stats: { employers: 127076, new: 0, removed: 0, agencies: 365 } }))).toBe(true);
  });
});
