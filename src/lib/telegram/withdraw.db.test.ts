import { afterAll, describe, expect, it, vi } from "vitest";
import { eq, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { job_sources, jobs, sponsors } from "@/db/schema";
import { withdrawPosts, type ChannelOps } from "./withdraw";

vi.setConfig({ testTimeout: 60_000 });

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
class Rollback extends Error {}
async function inRollback(fn: (tx: Tx) => Promise<void>) {
  await expect(
    db.transaction(async (tx) => {
      // Real posted jobs would mix with the test's own: count them as withdrawn here.
      await tx.update(jobs).set({ channel_withdrawn_at: new Date() }).where(isNotNull(jobs.channel_posted_at));
      await fn(tx);
      throw new Rollback();
    }),
  ).rejects.toBeInstanceOf(Rollback);
}

afterAll(async () => {
  await db.$client.end();
});

const now = new Date("2026-12-08T12:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);

// By default a job that lost Sponsorship offered, posted an hour ago.
type Seed = { title: string; label?: string | null; reason?: string | null; postedHoursAgo?: number | null; messageId?: number | null; withdrawn?: boolean; closed?: boolean };
async function seed(tx: Tx, list: Seed[]): Promise<number[]> {
  const [s] = await tx.insert(sponsors).values({ name: "ZZ Withdraw Co", name_normalised: "zz withdraw co", town: "Testtown" }).returning({ id: sponsors.id });
  const [src] = await tx.insert(job_sources).values({ sponsor_id: s.id, system: "greenhouse", board_key: `zz-withdraw-${s.id}` }).returning({ id: job_sources.id });
  const ids: number[] = [];
  for (const [i, j] of list.entries()) {
    const posted = j.postedHoursAgo === undefined ? 1 : j.postedHoursAgo;
    const [row] = await tx
      .insert(jobs)
      .values({
        source_id: src.id,
        sponsor_id: s.id,
        external_id: String(i),
        title: j.title,
        description_html: "",
        description_text: "",
        apply_url: `https://example.com/${i}`,
        locations: ["London, UK"],
        content_hash: "h",
        label: j.label === undefined ? "open_to_all" : j.label,
        label_reason: j.reason === undefined ? "ai_not_offered" : j.reason,
        channel_posted_at: posted === null ? null : hoursAgo(posted),
        channel_message_id: j.messageId === undefined ? 100 + i : j.messageId,
        channel_withdrawn_at: j.withdrawn ? hoursAgo(1) : null,
        closed_at: j.closed ? hoursAgo(1) : null,
      })
      .returning({ id: jobs.id });
    ids.push(row.id);
  }
  return ids;
}

// `fail` gives the error each call throws, worded as Telegram words it.
function fakeOps(fail: { remove?: string; edit?: string } = {}) {
  const removed: number[] = [];
  const edited: { messageId: number; html: string }[] = [];
  const ops: ChannelOps = {
    remove: async (messageId) => {
      if (fail.remove) throw new Error(fail.remove);
      removed.push(messageId);
    },
    edit: async (messageId, html) => {
      if (fail.edit) throw new Error(fail.edit);
      edited.push({ messageId, html });
    },
  };
  return { ops, removed, edited };
}

const FAST = { pauseMs: 0 };
const withdrawnAt = async (tx: Tx, id: number) => (await tx.select({ at: jobs.channel_withdrawn_at }).from(jobs).where(eq(jobs.id, id)))[0].at;

describe("withdrawPosts", () => {
  it("deletes the post of a job that lost Sponsorship offered within 47 hours, and records it", async () => {
    await inRollback(async (tx) => {
      const [id] = await seed(tx, [{ title: "Immigration Specialist", messageId: 101 }]);
      const { ops, removed, edited } = fakeOps();

      expect(await withdrawPosts(tx, ops, now, FAST)).toEqual([{ id, title: "Immigration Specialist", employer: "ZZ Withdraw Co", message_id: 101, reason: "lost", outcome: "deleted" }]);
      expect(removed).toEqual([101]);
      expect(edited).toEqual([]);
      expect(await withdrawnAt(tx, id)).toEqual(now);
    });
  });

  // Telegram allows deleting only within 48 hours; an hour is kept spare.
  it("edits an older post to a notice with the job's title and employer", async () => {
    await inRollback(async (tx) => {
      const [id] = await seed(tx, [{ title: "R&D Engineer", messageId: 102, postedHoursAgo: 47.5 }]);
      const { ops, removed, edited } = fakeOps();

      expect(await withdrawPosts(tx, ops, now, FAST)).toEqual([{ id, title: "R&D Engineer", employer: "ZZ Withdraw Co", message_id: 102, reason: "lost", outcome: "edited" }]);
      expect(removed).toEqual([]);
      expect(edited).toHaveLength(1);
      expect(edited[0].messageId).toBe(102);
      expect(edited[0].html).toContain("<b>R&amp;D Engineer</b>");
      expect(edited[0].html).toContain("🏢 ZZ Withdraw Co");
      expect(edited[0].html).toContain("This job no longer lists visa sponsorship.");
      expect(await withdrawnAt(tx, id)).toEqual(now);
    });
  });

  it("edits the post when Telegram won't delete it", async () => {
    await inRollback(async (tx) => {
      const [id] = await seed(tx, [{ title: "Analyst", messageId: 103 }]);
      const { ops, edited } = fakeOps({ remove: "Telegram: Bad Request: message can't be deleted" });

      expect((await withdrawPosts(tx, ops, now, FAST)).map((w) => w.outcome)).toEqual(["edited"]);
      expect(edited.map((e) => e.messageId)).toEqual([103]);
      expect(await withdrawnAt(tx, id)).toEqual(now);
    });
  });

  // The founder deleted some posts by hand (2026-12-07): there is nothing left to withdraw.
  it("records a post Telegram can't find to delete as already gone, without editing it", async () => {
    await inRollback(async (tx) => {
      const [id] = await seed(tx, [{ title: "Analyst", messageId: 105 }]);
      const { ops, edited } = fakeOps({ remove: "Telegram: Bad Request: message to delete not found" });

      expect(await withdrawPosts(tx, ops, now, FAST)).toEqual([{ id, title: "Analyst", employer: "ZZ Withdraw Co", message_id: 105, reason: "lost", outcome: "gone" }]);
      expect(edited).toEqual([]);
      expect(await withdrawnAt(tx, id)).toEqual(now);
    });
  });

  it("records a post Telegram can't find to edit as already gone", async () => {
    await inRollback(async (tx) => {
      const [id] = await seed(tx, [{ title: "Analyst", messageId: 106, postedHoursAgo: 72 }]);

      const out = await withdrawPosts(tx, fakeOps({ edit: "Telegram: Bad Request: message to edit not found" }).ops, now, FAST);
      expect(out).toEqual([{ id, title: "Analyst", employer: "ZZ Withdraw Co", message_id: 106, reason: "lost", outcome: "gone" }]);
      expect(await withdrawnAt(tx, id)).toEqual(now);
    });
  });

  // An earlier run edited the post but couldn't record it: the notice is already there.
  it("counts an edit Telegram calls unchanged as edited", async () => {
    await inRollback(async (tx) => {
      const [id] = await seed(tx, [{ title: "Analyst", messageId: 107, postedHoursAgo: 72 }]);
      const edit = "Telegram: Bad Request: message is not modified: specified new message content and reply markup are exactly the same as a current content and reply markup of the message";

      expect((await withdrawPosts(tx, fakeOps({ edit }).ops, now, FAST)).map((w) => w.outcome)).toEqual(["edited"]);
      expect(await withdrawnAt(tx, id)).toEqual(now);
    });
  });

  // Network trouble may clear up; a bot removed from the channel needs the founder. Neither means the post is gone.
  it.each(["fetch failed", "Telegram: Too Many Requests: retry after 5", "Telegram: Bad Request: chat not found"])(
    "reports a failed edit (%s), leaves the job unmarked, and tries again next time",
    async (error) => {
      await inRollback(async (tx) => {
        const [id] = await seed(tx, [{ title: "Analyst", messageId: 104, postedHoursAgo: 72 }]);

        expect(await withdrawPosts(tx, fakeOps({ edit: error }).ops, now, FAST)).toEqual([
          { id, title: "Analyst", employer: "ZZ Withdraw Co", message_id: 104, reason: "lost", outcome: "failed", error },
        ]);
        expect(await withdrawnAt(tx, id)).toBeNull();

        const { ops, edited } = fakeOps();
        expect((await withdrawPosts(tx, ops, now, FAST)).map((w) => w.outcome)).toEqual(["edited"]);
        expect(edited.map((e) => e.messageId)).toEqual([104]);
      });
    },
  );

  // Posts from before 2026-12-01 have no message ID: the founder removes them by hand.
  it("lists a job with no message ID for the founder, and records it", async () => {
    await inRollback(async (tx) => {
      const [id] = await seed(tx, [{ title: "Analyst", messageId: null }]);
      const { ops, removed, edited } = fakeOps();

      expect(await withdrawPosts(tx, ops, now, FAST)).toEqual([{ id, title: "Analyst", employer: "ZZ Withdraw Co", message_id: null, reason: "lost", outcome: "needs_you" }]);
      expect([...removed, ...edited]).toEqual([]);
      expect(await withdrawnAt(tx, id)).toEqual(now);
    });
  });

  it("leaves alone jobs waiting for their check, still offered, already withdrawn, never posted or unlabelled", async () => {
    await inRollback(async (tx) => {
      await seed(tx, [
        { title: "Waiting", reason: "awaiting_check" },
        { title: "Still offered", label: "sponsorship_offered", reason: "ai_offered" },
        { title: "Already withdrawn", withdrawn: true },
        { title: "Never posted", postedHoursAgo: null, messageId: null },
        { title: "Unlabelled", label: null, reason: null },
        { title: "Closed, never posted", closed: true, postedHoursAgo: null, messageId: null },
        { title: "Closed, already withdrawn", closed: true, withdrawn: true },
      ]);
      const { ops, removed, edited } = fakeOps();

      expect(await withdrawPosts(tx, ops, now, FAST)).toEqual([]);
      expect([...removed, ...edited]).toEqual([]);
    });
  });

  it("does nothing on a second call", async () => {
    await inRollback(async (tx) => {
      await seed(tx, [{ title: "Analyst" }, { title: "Engineer", postedHoursAgo: 72 }]);
      const { ops, removed, edited } = fakeOps();

      expect(await withdrawPosts(tx, ops, now, FAST)).toHaveLength(2);
      expect(await withdrawPosts(tx, ops, now, FAST)).toEqual([]);
      expect(removed).toHaveLength(1);
      expect(edited).toHaveLength(1);
    });
  });

  // A job that closes keeps its label, so it needs its own rule (founder 2026-12-18).
  describe("a job that closed", () => {
    const offered = { label: "sponsorship_offered", reason: "ai_offered", closed: true } as const;

    it("deletes its post within 47 hours", async () => {
      await inRollback(async (tx) => {
        const [id] = await seed(tx, [{ title: "Staff Nurse", messageId: 201, ...offered }]);
        const { ops, removed } = fakeOps();

        expect(await withdrawPosts(tx, ops, now, FAST)).toEqual([{ id, title: "Staff Nurse", employer: "ZZ Withdraw Co", message_id: 201, reason: "closed", outcome: "deleted" }]);
        expect(removed).toEqual([201]);
        expect(await withdrawnAt(tx, id)).toEqual(now);
      });
    });

    it("edits an older post to say the job has closed", async () => {
      await inRollback(async (tx) => {
        const [id] = await seed(tx, [{ title: "Staff Nurse", messageId: 202, postedHoursAgo: 72, ...offered }]);
        const { ops, edited } = fakeOps();

        expect((await withdrawPosts(tx, ops, now, FAST)).map((w) => [w.reason, w.outcome])).toEqual([["closed", "edited"]]);
        expect(edited.map((e) => e.messageId)).toEqual([202]);
        expect(edited[0].html).toBe(["⚪ <b>Job closed</b>", "", "<b>Staff Nurse</b>", "🏢 ZZ Withdraw Co", "", "This job is no longer advertised."].join("\n"));
        expect(await withdrawnAt(tx, id)).toEqual(now);
      });
    });

    // Closed is what matters now, whatever its label says.
    it("takes it down as closed even if it also lost its label, or waits for its check", async () => {
      await inRollback(async (tx) => {
        await seed(tx, [
          { title: "Lost its label", closed: true },
          { title: "Waiting", reason: "awaiting_check", closed: true },
        ]);
        const { ops } = fakeOps();

        expect((await withdrawPosts(tx, ops, now, FAST)).map((w) => [w.title, w.reason])).toEqual([["Lost its label", "closed"], ["Waiting", "closed"]]);
      });
    });
  });

  // Telegram allows about 20 messages a minute in a channel, as for new posts.
  it("waits between Telegram calls", async () => {
    await inRollback(async (tx) => {
      await seed(tx, [{ title: "One" }, { title: "Two" }, { title: "Three" }]);
      const started = Date.now();

      expect(await withdrawPosts(tx, fakeOps().ops, now, { pauseMs: 150 })).toHaveLength(3);
      expect(Date.now() - started).toBeGreaterThanOrEqual(300);
    });
  });

  // The run must end inside its time limit: what's left waits for the next run, unrecorded.
  it("stops at the deadline and leaves the rest for the next run", async () => {
    await inRollback(async (tx) => {
      const [id] = await seed(tx, [{ title: "Analyst" }]);
      const { ops, removed } = fakeOps();

      expect(await withdrawPosts(tx, ops, now, { pauseMs: 0, deadline: Date.now() - 1 })).toEqual([]);
      expect(removed).toEqual([]);
      expect(await withdrawnAt(tx, id)).toBeNull();
      expect(await withdrawPosts(tx, ops, now, FAST)).toHaveLength(1);
    });
  });
});
