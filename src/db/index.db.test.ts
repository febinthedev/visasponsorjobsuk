import { afterAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@/db";

afterAll(async () => {
  await db.$client.end({ timeout: 5 });
});

// Found 2026-11-30: with more queries in flight than connections (10), postgres.js pipelined
// several queries on one connection, and Supabase's transaction pooler stalled on them (the server
// sat in ClientRead forever). 26 of 35 concurrent job pages never finished loading.
describe("database client", () => {
  it("finishes many more concurrent queries than it has connections", async () => {
    const queries = Array.from({ length: 35 }, (_, i) => db.execute(sql`select ${i}::int as n, pg_sleep(0.05)`));
    const all = Promise.all(queries).then((rows) => rows.length);
    const stalled = new Promise((resolve) => setTimeout(() => resolve("stalled"), 20_000));
    expect(await Promise.race([all, stalled])).toBe(35);
  }, 30_000);
});
