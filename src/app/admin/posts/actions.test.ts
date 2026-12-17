import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, inArray, like } from "drizzle-orm";
import { db } from "@/db";
import { jobs, social_post_jobs, social_posts, sponsors } from "@/db/schema";
import { isAdmin } from "@/lib/auth/admin";
import { seedJobs, times } from "@/lib/posts/fixtures/seed";
import { startPost } from "@/lib/posts/store";
import * as actions from "./actions";

vi.mock("@/lib/auth/admin", () => ({ isAdmin: vi.fn() }));
vi.mock("next/cache", () => ({ refresh: vi.fn() })); // only works inside a real request

// Committed rows, in a made-up town so nothing else in the local database is picked; deleted afterwards.
const TOWN = "Zzaction";
let jobIds: number[];
let post: number;
beforeAll(async () => {
  jobIds = await seedJobs(db, times(14).map(() => ({ locations: [TOWN] })), "zz-actions");
  post = (await startPost(db, { kind: "round_up", design: "chat", field: "nursing", place: TOWN }))!;
});
afterAll(async () => {
  await db.delete(social_posts).where(inArray(social_posts.place, [TOWN, "Zzsame"]));
  await db.delete(sponsors).where(like(sponsors.name, "zz-actions%"));
  await db.$client.end();
});
beforeEach(() => vi.mocked(isAdmin).mockResolvedValue(true));

const everything = async () => {
  const posts = await db.select().from(social_posts).where(eq(social_posts.place, TOWN)).orderBy(social_posts.id);
  const rows = posts.length ? await db.select().from(social_post_jobs).where(inArray(social_post_jobs.post_id, posts.map((p) => p.id))).orderBy(social_post_jobs.post_id, social_post_jobs.position) : [];
  return JSON.stringify([posts, rows]);
};
// startPostAction ends by opening the new post, which Next.js does by throwing.
const run = (p: Promise<unknown>) => p.catch((e: { digest?: string }) => (e.digest?.startsWith("NEXT_REDIRECT") ? e.digest : Promise.reject(e)));

// Every action, with input an admin's call would change something with. In this order, each one does.
// A new action needs an entry here, so it can't be added without this test checking it.
const CALLS: { [name in keyof typeof actions]: () => unknown[] } = {
  startPostAction: () => [{ kind: "round_up", design: "landing", field: "nursing", place: TOWN }],
  swapJobsAction: () => [post, [jobIds[0]]],
  pickAgainAction: () => [post],
  makeSlidesAction: () => [post],
  saveCaptionAction: () => [post, "My own words"],
  markPostedAction: () => [post],
  unmarkPostedAction: () => [post],
};

describe("the post maker's actions", () => {
  it("are all in this test", () => expect(Object.keys(actions).sort()).toEqual(Object.keys(CALLS).sort()));

  it.each(Object.keys(CALLS) as (keyof typeof actions)[])("%s refuses anyone but an admin, and changes nothing", async (name) => {
    const action = actions[name] as (...args: unknown[]) => Promise<unknown>;
    const before = await everything();
    vi.mocked(isAdmin).mockResolvedValue(false);
    await expect(action(...CALLS[name]())).rejects.toThrow("Not allowed");
    expect(await everything()).toBe(before);

    vi.mocked(isAdmin).mockResolvedValue(true);
    await run(action(...CALLS[name]()));
    expect(await everything()).not.toBe(before); // so the refused call really would have changed something
  });
});

describe("startPostAction", () => {
  it("opens the new post", async () => {
    const digest = await run(actions.startPostAction({ kind: "round_up", design: "chat", field: "nursing", place: TOWN }));
    expect(digest).toMatch(/;\/admin\/posts\/\d+;/);
  });

  it.each([
    ["a made-up field", { kind: "round_up", design: "chat", field: "astronauts", place: null }],
    ["a made-up design", { kind: "round_up", design: "poster", field: "nursing", place: TOWN }],
    ["a made-up kind", { kind: "story", design: "chat" }],
    ["no field", { kind: "round_up", design: "chat", place: TOWN }],
    ["a place that isn't text", { kind: "round_up", design: "chat", field: "nursing", place: 7 }],
  ])("throws out %s", async (_, input) => {
    const before = await everything();
    await expect(actions.startPostAction(input as never)).rejects.toThrow("Bad request");
    expect(await everything()).toBe(before);
  });

  it.each([
    ["a place with too few jobs", { kind: "round_up", design: "chat", field: "nursing", place: "Leeds" }],
    ["a field with too few jobs", { kind: "round_up", design: "chat", field: "finance", place: null }],
    ["any field, without a place", { kind: "round_up", design: "chat", field: "any", place: null }],
  ])("says no to %s", async (_, input) => {
    const before = await everything();
    expect(await actions.startPostAction(input as never)).toBe(false);
    expect(await everything()).toBe(before);
  });
});

describe("startPostAction, with a town the page doesn't offer", () => {
  // Six jobs, but from two employers: the page only offers towns with jobs from at least three.
  it("says no to a place whose jobs come from fewer than three employers", async () => {
    const ids = await seedJobs(db, times(6).map(() => ({ locations: ["Zzsame"] })), "zz-actions-same");
    const [first, second] = await db.select({ sponsor_id: jobs.sponsor_id }).from(jobs).where(inArray(jobs.id, ids.slice(0, 2)));
    await db.update(jobs).set({ sponsor_id: first.sponsor_id }).where(inArray(jobs.id, ids.slice(2, 4)));
    await db.update(jobs).set({ sponsor_id: second.sponsor_id }).where(inArray(jobs.id, ids.slice(4)));
    expect(await actions.startPostAction({ kind: "round_up", design: "chat", field: "nursing", place: "Zzsame" })).toBe(false);
    expect(await db.select().from(social_posts).where(eq(social_posts.place, "Zzsame"))).toEqual([]);
  });
});

describe("the other actions", () => {
  it.each([["abc"], [-1], [1.5], [0], [null]])("throw out the post %s", async (id) => {
    const before = await everything();
    for (const [name, args] of Object.entries(CALLS)) {
      if (name === "startPostAction") continue;
      const [, ...rest] = args();
      await expect((actions[name as keyof typeof actions] as (...a: unknown[]) => Promise<unknown>)(id, ...rest), name).rejects.toThrow("Bad request");
    }
    expect(await everything()).toBe(before);
  });

  it.each([[[1.5]], [["1"]], ["1"], [[1, 2, 3, 4, 5, 6, 7]]])("swapJobsAction throws out the jobs %j", async (ids) => {
    await expect(actions.swapJobsAction(post, ids as never)).rejects.toThrow("Bad request");
  });

  it("saveCaptionAction throws out a caption longer than Instagram allows", async () => {
    await expect(actions.saveCaptionAction(post, "x".repeat(2201))).rejects.toThrow("Bad request");
    await expect(actions.saveCaptionAction(post, 7 as never)).rejects.toThrow("Bad request");
  });
});
