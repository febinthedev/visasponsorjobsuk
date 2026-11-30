import { describe, expect, it } from "vitest";
import { runReport } from "./run-report";

const url = "https://github.com/owner/repo/actions/runs/1";
// Stats as the real runs recorded them on 2026-11-30.
const jobsRun = {
  kind: "jobs",
  status: "succeeded",
  error: null,
  stats: {
    minutes: 6.4, boards: 746, read: 742, errors: 2, added: 4, updated: 1132, closed: 763,
    labels: { by_label: { open_to_all: 1058, likely_eligible: 49, sponsorship_offered: 20, likely_eligible_new_entrant: 9 } },
    channel: { posted: 3, waiting: 0, error: null },
  },
};
const live = { sponsorship_offered: 213, likely_eligible: 116, likely_eligible_new_entrant: 21, open_to_all: 7171 };

describe("runReport", () => {
  it("summarises a job collection run", () => {
    expect(runReport({ workflow: "Job collection", outcome: "success", url, run: jobsRun, live })).toBe(
      [
        "✅ <b>Job collection</b> succeeded in 6.4 min",
        "Boards: 742 of 746 read, 2 errors",
        "Jobs: 4 added, 1,132 updated, 763 closed",
        "Labelled: 20 Sponsorship offered, 49 Likely eligible, 9 New entrants, 1,058 Open to all",
        "Channel: 3 posted, 0 waiting",
        "Live now: 213 Sponsorship offered, 116 Likely eligible, 21 New entrants, 7,171 Open to all",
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
