import { afterAll, describe, expect, it, vi } from "vitest";
import { and, eq, isNull, like } from "drizzle-orm";
import { db } from "@/db";
import { job_sources, jobs, sponsors } from "@/db/schema";
import { postNewJobs } from "./channel";

vi.setConfig({ testTimeout: 60_000 });

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
class Rollback extends Error {}
async function inRollback(fn: (tx: Tx) => Promise<void>) {
  await expect(
    db.transaction(async (tx) => {
      // Real jobs waiting to be posted would mix with the test's own: count them as posted here.
      await tx.update(jobs).set({ channel_posted_at: new Date() }).where(and(isNull(jobs.channel_posted_at), eq(jobs.label, "sponsorship_offered")));
      await fn(tx);
      throw new Rollback();
    }),
  ).rejects.toBeInstanceOf(Rollback);
}

afterAll(async () => {
  await db.$client.end();
});

const now = new Date("2026-11-30T12:00:00Z");
async function seed(tx: Tx, list: { title: string; label: string | null; closed?: boolean; posted?: boolean; seen: string; date?: string }[]) {
  const [s] = await tx.insert(sponsors).values({ name: "ZZ Channel Co", name_normalised: "zz channel co", town: "Testtown" }).returning({ id: sponsors.id });
  const [src] = await tx.insert(job_sources).values({ sponsor_id: s.id, system: "greenhouse", board_key: `zz-channel-${s.id}` }).returning({ id: job_sources.id });
  for (const [i, j] of list.entries()) {
    await tx.insert(jobs).values({
      source_id: src.id,
      sponsor_id: s.id,
      external_id: String(i),
      title: j.title,
      description_html: "",
      description_text: "",
      apply_url: `https://example.com/${i}`,
      locations: ["London, UK"],
      content_hash: "h",
      label: j.label,
      label_evidence: j.label === "sponsorship_offered" ? "We do sponsor visas!" : null,
      first_seen_at: new Date(j.seen),
      posted_at: j.date ? new Date(j.date) : null,
      closed_at: j.closed ? now : null,
      channel_posted_at: j.posted ? now : null,
    });
  }
}
const postedTitles = async (tx: Tx) => (await tx.select({ t: jobs.title }).from(jobs).where(and(eq(jobs.channel_posted_at, now)))).map((r) => r.t).sort();

describe("postNewJobs", () => {
  // Only Sponsorship offered jobs (founder 2026-12-01).
  it("posts live Sponsorship offered jobs not posted yet, oldest first, and records them", async () => {
    await inRollback(async (tx) => {
      await seed(tx, [
        { title: "Offered", label: "sponsorship_offered", seen: "2026-11-30T10:00:00Z" },
        { title: "Earlier", label: "sponsorship_offered", seen: "2026-11-30T09:00:00Z" },
        { title: "Open", label: "open_to_all", seen: "2026-11-30T08:00:00Z" },
        { title: "Unlabelled", label: null, seen: "2026-11-30T09:00:00Z" },
        { title: "Closed", label: "sponsorship_offered", closed: true, seen: "2026-11-30T09:00:00Z" },
        { title: "Over 3 months old", label: "sponsorship_offered", seen: "2026-11-30T09:00:00Z", date: "2026-08-29" }, // founder 2026-12-03
        { title: "Already posted", label: "sponsorship_offered", posted: true, seen: "2026-11-30T09:00:00Z" },
      ]);
      const sent: string[] = [];
      const r = await postNewJobs(tx, async (html) => { sent.push(html); return 1; }, now, { pauseMs: 0 });

      expect(r).toEqual({ posted: 2, waiting: 0, error: null });
      expect(sent.map((h) => h.match(/\n<b>(.+)<\/b>\n/)![1])).toEqual(["Earlier", "Offered"]);
      expect(sent[1]).toContain("🏢 ZZ Channel Co");
      expect(await postedTitles(tx)).toEqual(["Already posted", "Earlier", "Offered"]);
    });
  });

  // Date order, NHS or not, so the channel reads as a timeline with the newest jobs at the bottom
  // (founder 2026-12-18, new channel). A job's date is its ad's date, or when we first saw it.
  it("posts every job in date order, oldest ad first, NHS or not", async () => {
    await inRollback(async (tx) => {
      await seed(tx, [
        { title: "Older NHS", label: "sponsorship_offered", seen: "2026-11-30T08:00:00Z", date: "2026-11-20" },
        { title: "Newer NHS", label: "sponsorship_offered", seen: "2026-11-30T08:00:00Z", date: "2026-11-29" },
      ]);
      await tx.update(job_sources).set({ system: "nhs_jobs" }).where(like(job_sources.board_key, "zz-channel-%"));
      const [src] = await tx.select().from(job_sources).where(like(job_sources.board_key, "zz-channel-%"));
      const [other] = await tx.insert(job_sources).values({ sponsor_id: src.sponsor_id, system: "greenhouse", board_key: "zz-channel-other" }).returning();
      const job = { source_id: other.id, sponsor_id: src.sponsor_id, description_html: "", description_text: "", locations: ["London"], content_hash: "h", label: "sponsorship_offered" as const };
      await tx.insert(jobs).values([
        { ...job, external_id: "x", title: "Engineer", apply_url: "https://example.com/x", first_seen_at: new Date("2026-11-30T07:00:00Z") },
        { ...job, external_id: "y", title: "Designer", apply_url: "https://example.com/y", first_seen_at: new Date("2026-11-30T09:00:00Z"), posted_at: new Date("2026-11-25") },
      ]);
      const sent: string[] = [];
      await postNewJobs(tx, async (html) => { sent.push(html); return 1; }, now, { pauseMs: 0 });
      expect(sent.map((h) => h.match(/\n<b>(.+)<\/b>\n/)![1])).toEqual(["Older NHS", "Designer", "Newer NHS", "Engineer"]);
    });
  });

  // So a post can be deleted later when its job closes or its label was wrong (founder 2026-12-01).
  it("records the Telegram message ID of each post", async () => {
    await inRollback(async (tx) => {
      await seed(tx, ["A", "B"].map((t, i) => ({ title: t, label: "sponsorship_offered", seen: `2026-11-30T0${i}:00:00Z` })));
      let id = 500;
      await postNewJobs(tx, async () => ++id, now, { pauseMs: 0 });
      const rows = await tx.select({ t: jobs.title, m: jobs.channel_message_id }).from(jobs).where(eq(jobs.channel_posted_at, now)).orderBy(jobs.title);
      expect(rows).toEqual([{ t: "A", m: 501 }, { t: "B", m: 502 }]);
    });
  });

  // Every waiting job, not 20 a run (founder 2026-12-05).
  it("posts every waiting job when no limit is given", async () => {
    await inRollback(async (tx) => {
      await seed(tx, Array.from({ length: 21 }, (_, i) => ({ title: `Job ${i}`, label: "sponsorship_offered", seen: `2026-11-30T${String(i).padStart(2, "0")}:00:00Z` })));
      const r = await postNewJobs(tx, async () => 1, now, { pauseMs: 0 });
      expect(r).toEqual({ posted: 21, waiting: 0, error: null });
    });
  });

  // So a collection run ends inside the workflow's time limit.
  it("stops starting posts at the deadline; the rest wait for the next run", async () => {
    await inRollback(async (tx) => {
      await seed(tx, ["A", "B", "C"].map((t, i) => ({ title: t, label: "sponsorship_offered", seen: `2026-11-30T0${i}:00:00Z` })));
      vi.useFakeTimers({ toFake: ["Date"] });
      try {
        const deadline = Date.now() + 60_000;
        const slowPost = async () => (vi.setSystemTime(Date.now() + 61_000), 1);
        const r = await postNewJobs(tx, slowPost, now, { pauseMs: 0, deadline });
        expect(r).toEqual({ posted: 1, waiting: 2, error: null });
      } finally {
        vi.useRealTimers();
      }
    });
  });

  it("posts at most the limit per run; the rest wait for the next run", async () => {
    await inRollback(async (tx) => {
      await seed(tx, ["A", "B", "C"].map((t, i) => ({ title: t, label: "sponsorship_offered", seen: `2026-11-30T0${i}:00:00Z` })));
      const r = await postNewJobs(tx, async () => 1, now, { pauseMs: 0, limit: 2 });
      expect(r).toEqual({ posted: 2, waiting: 1, error: null });
    });
  });

  // Collection and the sponsorship check can post at the same time (design 2026-12-08 §9).
  it("skips a job another run claimed while this one was posting", async () => {
    await inRollback(async (tx) => {
      await seed(tx, ["A", "B"].map((t, i) => ({ title: t, label: "sponsorship_offered", seen: `2026-11-30T0${i}:00:00Z` })));
      const sent: string[] = [];
      const send = async (html: string) => {
        sent.push(html);
        // Meanwhile another run posts B.
        if (sent.length === 1) await tx.update(jobs).set({ channel_posted_at: new Date("2026-11-30T11:59:00Z"), channel_message_id: 9 }).where(eq(jobs.title, "B"));
        return 1;
      };
      const r = await postNewJobs(tx, send, now, { pauseMs: 0 });
      expect(sent).toHaveLength(1);
      expect(r).toEqual({ posted: 1, waiting: 0, error: null });
    });
  });

  it("stops at the first failure and leaves that job for the next run", async () => {
    await inRollback(async (tx) => {
      await seed(tx, ["A", "B"].map((t, i) => ({ title: t, label: "sponsorship_offered", seen: `2026-11-30T0${i}:00:00Z` })));
      let calls = 0;
      const r = await postNewJobs(tx, async () => { if (++calls === 2) throw new Error("Telegram: Too Many Requests"); return calls; }, now, { pauseMs: 0 });
      expect(r).toEqual({ posted: 1, waiting: 1, error: "Telegram: Too Many Requests" });
      expect(await postedTitles(tx)).toEqual(["A"]);
    });
  });
});
