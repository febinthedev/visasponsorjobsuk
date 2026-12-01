import { afterAll, describe, expect, it, vi } from "vitest";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/db";
import { job_sources, jobs, sponsors } from "@/db/schema";
import { POSTED_LABELS } from "./job-post";
import { postNewJobs } from "./channel";

vi.setConfig({ testTimeout: 60_000 });

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
class Rollback extends Error {}
async function inRollback(fn: (tx: Tx) => Promise<void>) {
  await expect(
    db.transaction(async (tx) => {
      // Real jobs waiting to be posted would mix with the test's own: count them as posted here.
      await tx.update(jobs).set({ channel_posted_at: new Date() }).where(and(isNull(jobs.channel_posted_at), inArray(jobs.label, POSTED_LABELS)));
      await fn(tx);
      throw new Rollback();
    }),
  ).rejects.toBeInstanceOf(Rollback);
}

afterAll(async () => {
  await db.$client.end();
});

const now = new Date("2026-11-30T12:00:00Z");
async function seed(tx: Tx, list: { title: string; label: string | null; closed?: boolean; posted?: boolean; seen: string }[]) {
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
      closed_at: j.closed ? now : null,
      channel_posted_at: j.posted ? now : null,
    });
  }
}
const postedTitles = async (tx: Tx) => (await tx.select({ t: jobs.title }).from(jobs).where(and(eq(jobs.channel_posted_at, now)))).map((r) => r.t).sort();

describe("postNewJobs", () => {
  it("posts live Sponsorship offered and Likely eligible jobs not posted yet, oldest first, and records them", async () => {
    await inRollback(async (tx) => {
      await seed(tx, [
        { title: "Offered", label: "sponsorship_offered", seen: "2026-11-30T10:00:00Z" },
        { title: "Eligible", label: "likely_eligible", seen: "2026-11-30T09:00:00Z" },
        { title: "Entrant", label: "likely_eligible_new_entrant", seen: "2026-11-30T11:00:00Z" },
        { title: "Open", label: "open_to_all", seen: "2026-11-30T09:00:00Z" },
        { title: "Unlabelled", label: null, seen: "2026-11-30T09:00:00Z" },
        { title: "Closed", label: "sponsorship_offered", closed: true, seen: "2026-11-30T09:00:00Z" },
        { title: "Already posted", label: "sponsorship_offered", posted: true, seen: "2026-11-30T09:00:00Z" },
      ]);
      const sent: string[] = [];
      const r = await postNewJobs(tx, async (html) => { sent.push(html); return 1; }, now, { pauseMs: 0 });

      expect(r).toEqual({ posted: 3, waiting: 0, error: null });
      expect(sent.map((h) => h.match(/\n<b>(.+)<\/b>\n/)![1])).toEqual(["Eligible", "Offered", "Entrant"]);
      expect(sent[1]).toContain("🏢 ZZ Channel Co");
      expect(await postedTitles(tx)).toEqual(["Already posted", "Eligible", "Entrant", "Offered"]);
    });
  });

  // So a post can be deleted later when its job closes or its label was wrong (founder 2026-12-01).
  it("records the Telegram message ID of each post", async () => {
    await inRollback(async (tx) => {
      await seed(tx, ["A", "B"].map((t, i) => ({ title: t, label: "likely_eligible", seen: `2026-11-30T0${i}:00:00Z` })));
      let id = 500;
      await postNewJobs(tx, async () => ++id, now, { pauseMs: 0 });
      const rows = await tx.select({ t: jobs.title, m: jobs.channel_message_id }).from(jobs).where(eq(jobs.channel_posted_at, now)).orderBy(jobs.title);
      expect(rows).toEqual([{ t: "A", m: 501 }, { t: "B", m: 502 }]);
    });
  });

  it("posts at most the limit per run; the rest wait for the next run", async () => {
    await inRollback(async (tx) => {
      await seed(tx, ["A", "B", "C"].map((t, i) => ({ title: t, label: "likely_eligible", seen: `2026-11-30T0${i}:00:00Z` })));
      const r = await postNewJobs(tx, async () => 1, now, { pauseMs: 0, limit: 2 });
      expect(r).toEqual({ posted: 2, waiting: 1, error: null });
    });
  });

  it("stops at the first failure and leaves that job for the next run", async () => {
    await inRollback(async (tx) => {
      await seed(tx, ["A", "B"].map((t, i) => ({ title: t, label: "likely_eligible", seen: `2026-11-30T0${i}:00:00Z` })));
      let calls = 0;
      const r = await postNewJobs(tx, async () => { if (++calls === 2) throw new Error("Telegram: Too Many Requests"); return calls; }, now, { pauseMs: 0 });
      expect(r).toEqual({ posted: 1, waiting: 1, error: "Telegram: Too Many Requests" });
      expect(await postedTitles(tx)).toEqual(["A"]);
    });
  });
});
