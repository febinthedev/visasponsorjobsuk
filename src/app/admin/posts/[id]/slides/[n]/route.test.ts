import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { social_posts } from "@/db/schema";
import { isAdmin } from "@/lib/auth/admin";
import { roundUpFacts } from "@/lib/posts/facts";
import { candidate } from "@/lib/posts/fixtures/candidate";
import { GET } from "./route";

vi.mock("@/lib/auth/admin", () => ({ isAdmin: vi.fn() }));

const jobs = Array.from({ length: 6 }, (_, i) => candidate({ id: i + 1, title: `Staff Nurse ${i + 1}` }));
const facts = roundUpFacts(jobs, jobs, "nursing", null);
let made: number;
let waiting: number;
beforeAll(async () => {
  [{ id: made }, { id: waiting }] = await db
    .insert(social_posts)
    .values([
      { kind: "round_up", design: "landing", field: "nursing", facts, caption: "A caption" },
      { kind: "round_up", design: "landing", field: "nursing" }, // still in step 2: no slides yet
    ])
    .returning();
});
afterAll(async () => {
  await db.delete(social_posts).where(inArray(social_posts.id, [made, waiting]));
  await db.$client.end();
});
beforeEach(() => vi.mocked(isAdmin).mockResolvedValue(true));

const get = (id: unknown, n: unknown) => GET(new Request(`http://localhost/admin/posts/${id}/slides/${n}`), { params: Promise.resolve({ id: String(id), n: String(n) }) });

describe("a slide's image", () => {
  it("is a PNG for an admin, kept out of every shared cache", { timeout: 30_000 }, async () => {
    const res = await get(made, 8);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/png");
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(Buffer.from(await res.arrayBuffer()).subarray(1, 4).toString()).toBe("PNG");
  });

  it("isn't there for anyone else", async () => {
    vi.mocked(isAdmin).mockResolvedValue(false);
    expect((await get(made, 1)).status).toBe(404);
  });

  it.each([
    ["slide 9 of 8", () => [made, 9]],
    ["slide 0", () => [made, 0]],
    ["slide abc", () => [made, "abc"]],
    ["slide 1.5", () => [made, "1.5"]],
    ["post abc", () => ["abc", 1]],
    ["a post that doesn't exist", () => [999_999_999, 1]],
    ["a post whose slides aren't made", () => [waiting, 1]],
  ])("isn't there for %s", async (_, args) => {
    const [id, n] = args();
    expect((await get(id, n)).status).toBe(404);
  });
});
