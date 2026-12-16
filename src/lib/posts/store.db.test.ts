import { afterAll, describe, expect, it } from "vitest";
import { eq, inArray, like } from "drizzle-orm";
import { db } from "@/db";
import { jobs, social_posts, sponsors } from "@/db/schema";
import type { Db } from "@/lib/jobs/queries";
import { inRollback, seedJobs, SLIDES, times } from "./fixtures/seed";
import { getPost, makeSlides, markPosted, pickAgain, saveCaption, startPost, suggestedDesign, swapJobs, unfinishedPost, unmarkPosted } from "./store";
import type { RoundUpFacts } from "./types";

afterAll(async () => {
  await db.$client.end();
});

const nursing = { kind: "round_up", design: "chat", field: "nursing", place: null } as const;
const start = async (tx: Db) => (await startPost(tx, nursing))!;
const jobIds = async (tx: Db, post: number) => (await getPost(tx, post))!.jobs.map((j) => j.id);
const close = (tx: Db, id: number) => tx.update(jobs).set({ closed_at: new Date() }).where(eq(jobs.id, id));

describe("startPost", () => {
  it("picks six jobs, in the order the page lists them, and waits for the slides", async () => {
    await inRollback(async (tx) => {
      const ids = await seedJobs(tx, times(8));
      const post = (await getPost(tx, await start(tx)))!;
      expect(post).toMatchObject({ ...nursing, facts: null, caption: null, posted_at: null, gone: [] });
      expect(post.jobs.map((j) => j.id)).toEqual(ids.slice(0, 6)); // newest first
      expect(post.jobs[0]).toMatchObject({ title: "Staff Nurse 1", employer: "zz-post Trust 1", place: "Leeds", pay: "£30,000 to £40,000", apply_url: "https://example.com/1" });
    });
  });

  it("starts nothing when there aren't six jobs", async () => {
    await inRollback(async (tx) => {
      await seedJobs(tx, times(5));
      expect(await startPost(tx, nursing)).toBeNull();
      expect(await tx.select().from(social_posts)).toEqual([]);
    });
  });

  it("makes a weekly numbers post's slides and caption straight away", async () => {
    await inRollback(async (tx) => {
      await seedJobs(tx, times(5));
      const post = (await getPost(tx, (await startPost(tx, { kind: "weekly_numbers", design: "landing" }))!))!;
      expect(post).toMatchObject({ kind: "weekly_numbers", field: null, jobs: [], gone: [], facts: { kind: "weekly_numbers", total: 5 } });
      expect(post.caption).toContain("5 new UK jobs this week");
    });
  });

  // Landing says "These five places have the most".
  it("starts no weekly numbers post with fewer than five towns", async () => {
    await inRollback(async (tx) => {
      await seedJobs(tx, times(4));
      expect(await startPost(tx, { kind: "weekly_numbers", design: "landing" })).toBeNull();
    });
  });
});

describe("swapJobs", () => {
  it("puts the next best job in the old one's place, and never brings the old one back into this post", async () => {
    await inRollback(async (tx) => {
      const [a, b, c, d, e, f, g, h] = await seedJobs(tx, times(8));
      const post = await start(tx);
      expect(await swapJobs(tx, post, [b])).toBe(true);
      expect(await jobIds(tx, post)).toEqual([a, g, c, d, e, f]);
      expect(await swapJobs(tx, post, [g])).toBe(true);
      expect(await jobIds(tx, post)).toEqual([a, h, c, d, e, f]);
      expect(await swapJobs(tx, post, [h])).toBe(false); // only b and g are left, and both were swapped out
      expect(await jobIds(tx, post)).toEqual([a, h, c, d, e, f]);
      expect(await jobIds(tx, await start(tx))).toContain(b); // another post can have it
    });
  });

  it("does nothing when the job has already been swapped out (a double tap)", async () => {
    await inRollback(async (tx) => {
      const [a] = await seedJobs(tx, times(9));
      const post = await start(tx);
      await swapJobs(tx, post, [a]);
      const after = await jobIds(tx, post);
      expect(await swapJobs(tx, post, [a])).toBe(true);
      expect(await jobIds(tx, post)).toEqual(after);
    });
  });

  it("makes the slides and caption again, if they were already made", async () => {
    await inRollback(async (tx) => {
      const [a, b, c, d, e, f, g, h] = await seedJobs(tx, times(8));
      const post = await start(tx);
      await makeSlides(tx, post);
      await saveCaption(tx, post, "My own words");
      await close(tx, a);
      await tx.delete(jobs).where(eq(jobs.id, c));
      expect((await getPost(tx, post))!.gone).toEqual([{ id: c, title: "Staff Nurse 3" }, { id: a, title: "Staff Nurse 1" }]); // in the slides' order

      expect(await swapJobs(tx, post, [a, c])).toBe(true);
      const { jobs: list, facts, caption, gone } = (await getPost(tx, post))!;
      expect(list.map((j) => j.id)).toEqual([g, b, h, d, e, f]);
      expect((facts as RoundUpFacts).jobs.map((j) => j.id)).toEqual([h, g, f, e, d, b]); // highest pay first
      expect(caption).toContain("1. Staff Nurse 8, ");
      expect(caption).not.toContain("My own words");
      expect(gone).toEqual([]);
    });
  });

  it("changes nothing in finished slides while another of their jobs is gone", async () => {
    await inRollback(async (tx) => {
      const [a, b] = await seedJobs(tx, times(8));
      const post = await start(tx);
      await makeSlides(tx, post);
      await close(tx, a);
      const before = await getPost(tx, post);
      expect(await swapJobs(tx, post, [b])).toBe(false);
      expect(await getPost(tx, post)).toEqual(before);
    });
  });

  // On its own connections, so the two really run at once; the rows are deleted afterwards.
  it("leaves six different jobs when two are swapped at the same moment", async () => {
    const tag = "zz-swap";
    try {
      const ids = await seedJobs(db, times(9).map(() => ({ locations: ["Zzville"] })), tag);
      const post = (await startPost(db, { ...nursing, place: "Zzville" }))!;
      expect(await Promise.all([swapJobs(db, post, [ids[0]]), swapJobs(db, post, [ids[1]])])).toEqual([true, true]);
      expect((await jobIds(db, post)).sort()).toEqual(ids.slice(2, 8).sort());
      // The same job, tapped twice: one job changes, not two.
      await Promise.all([swapJobs(db, post, [ids[2]]), swapJobs(db, post, [ids[2]])]);
      expect((await jobIds(db, post)).sort()).toEqual(ids.slice(3, 9).sort());
    } finally {
      await db.delete(social_posts).where(eq(social_posts.place, "Zzville"));
      await db.delete(sponsors).where(like(sponsors.name, `${tag}%`));
    }
  });
});

describe("pickAgain", () => {
  it("replaces all six, and none of them comes back", async () => {
    await inRollback(async (tx) => {
      const ids = await seedJobs(tx, times(13));
      const post = await start(tx);
      expect(await pickAgain(tx, post)).toBe(true);
      expect(await jobIds(tx, post)).toEqual(ids.slice(6, 12));
      expect(await pickAgain(tx, post)).toBe(false); // one job left
      expect(await jobIds(tx, post)).toEqual(ids.slice(6, 12));
    });
  });
});

describe("makeSlides", () => {
  it("copies what the slides show, highest pay first, and writes the caption", async () => {
    await inRollback(async (tx) => {
      const ids = await seedJobs(tx, times(9));
      const post = await start(tx);
      expect(await makeSlides(tx, post)).toBe(true);
      const { facts, caption } = (await getPost(tx, post))!;
      expect(facts).toMatchObject({ kind: "round_up", field: "nursing", place: null, total: 9, more: 3, credit: true });
      expect((facts as RoundUpFacts).jobs.map((j) => j.id)).toEqual(ids.slice(0, 6).reverse());
      expect(caption).toContain("Looking for a nursing job in the UK");
    });
  });

  it("keeps the caption's edits when it's tapped twice", async () => {
    await inRollback(async (tx) => {
      await seedJobs(tx, times(6));
      const post = await start(tx);
      await makeSlides(tx, post);
      await saveCaption(tx, post, "My own words");
      expect(await makeSlides(tx, post)).toBe(true);
      expect((await getPost(tx, post))!.caption).toBe("My own words");
    });
  });

  it("isn't changed by anything that happens to the jobs later", async () => {
    await inRollback(async (tx) => {
      const ids = await seedJobs(tx, times(6));
      const post = await start(tx);
      await makeSlides(tx, post);
      const { facts } = (await getPost(tx, post))!;
      await tx.update(jobs).set({ title: "Another title" }).where(inArray(jobs.id, ids));
      await tx.delete(jobs).where(eq(jobs.id, ids[0]));
      expect((await getPost(tx, post))!.facts).toEqual(facts);
    });
  });

  it.each([
    ["closed", { closed_at: new Date() }],
    ["lost its label", { label: "open_to_all" }],
    ["left the channel", { channel_withdrawn_at: new Date() }],
    ["no longer states its pay", { salary_min: null, salary_max: null }],
  ])("names a job that has %s, and makes no slides with it", async (_, change) => {
    await inRollback(async (tx) => {
      const [id] = await seedJobs(tx, times(6));
      const post = await start(tx);
      await tx.update(jobs).set(change).where(eq(jobs.id, id));
      expect((await getPost(tx, post))!.gone).toEqual([{ id, title: "Staff Nurse 1" }]);
      expect(await makeSlides(tx, post)).toBe(false);
      expect((await getPost(tx, post))!.facts).toBeNull();
    });
  });

  it("makes none when a job has been deleted, until its place is filled", async () => {
    await inRollback(async (tx) => {
      const [a, b, c, d, e, f, g] = await seedJobs(tx, times(7));
      const post = await start(tx);
      await tx.delete(jobs).where(eq(jobs.id, b));
      expect(await makeSlides(tx, post)).toBe(false);
      expect(await swapJobs(tx, post, [])).toBe(true);
      expect(await jobIds(tx, post)).toEqual([a, g, c, d, e, f]);
      expect(await makeSlides(tx, post)).toBe(true);
    });
  });
});

describe("marking as posted", () => {
  it("keeps its jobs out of the next post, until it's undone", async () => {
    await inRollback(async (tx) => {
      const ids = await seedJobs(tx, times(12));
      const post = await start(tx);
      await makeSlides(tx, post);
      await markPosted(tx, post);
      const { posted_at, gone } = (await getPost(tx, post))!;
      expect(posted_at).toBeInstanceOf(Date);
      expect(gone).toEqual([]); // being used here doesn't make its own jobs unfit
      expect(await jobIds(tx, await start(tx))).toEqual(ids.slice(6, 12));
      await unmarkPosted(tx, post);
      expect((await getPost(tx, post))!.posted_at).toBeNull();
      expect(await jobIds(tx, await start(tx))).toEqual(ids.slice(0, 6));
    });
  });

  it("stops its jobs being changed, and waits for the slides", async () => {
    await inRollback(async (tx) => {
      const [a] = await seedJobs(tx, times(13));
      const post = await start(tx);
      await markPosted(tx, post);
      expect((await getPost(tx, post))!.posted_at).toBeNull();
      await makeSlides(tx, post);
      await markPosted(tx, post);
      const before = await getPost(tx, post);
      expect(await swapJobs(tx, post, [a])).toBe(false);
      expect(await pickAgain(tx, post)).toBe(false);
      expect(await getPost(tx, post)).toEqual(before);
    });
  });
});

describe("getPost", () => {
  it("gives null for a post that doesn't exist", async () => {
    await inRollback(async (tx) => expect(await getPost(tx, 999_999_999)).toBeNull());
  });
});

describe("unfinishedPost", () => {
  it("gives the newest post of the last 7 days that isn't posted", async () => {
    await inRollback(async (tx) => {
      const post = { kind: "weekly_numbers", design: "chat", ...SLIDES } as const;
      const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000);
      expect(await unfinishedPost(tx)).toBeNull();
      await tx.insert(social_posts).values({ ...post, created_at: daysAgo(8) });
      expect(await unfinishedPost(tx)).toBeNull();
      const [older, newer] = await tx.insert(social_posts).values([{ ...post, created_at: daysAgo(6) }, { ...post, created_at: daysAgo(1) }]).returning();
      expect(await unfinishedPost(tx)).toBe(newer.id);
      await markPosted(tx, newer.id);
      expect(await unfinishedPost(tx)).toBe(older.id);
    });
  });
});

describe("suggestedDesign", () => {
  it("suggests one that was never posted, then the one posted longest ago", async () => {
    await inRollback(async (tx) => {
      const posted = (design: "name_badge" | "landing" | "chat", day: number) =>
        tx.insert(social_posts).values({ kind: "weekly_numbers", design, ...SLIDES, posted_at: new Date(Date.UTC(2026, 11, day)) });
      expect(await suggestedDesign(tx)).toBe("name_badge");
      await posted("name_badge", 1);
      await tx.insert(social_posts).values({ kind: "weekly_numbers", design: "landing", ...SLIDES }); // not posted, so it doesn't count
      expect(await suggestedDesign(tx)).toBe("landing");
      await posted("landing", 2);
      await posted("chat", 3);
      expect(await suggestedDesign(tx)).toBe("name_badge");
      await posted("name_badge", 4);
      expect(await suggestedDesign(tx)).toBe("landing");
    });
  });
});
