import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { isAdmin } from "./admin";
import { ensureProfile } from "./profile";

// The session as Supabase reads it from the cookies; the roles are real rows in the local database.
let claims: { sub: string } | null = null;
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getClaims: async () => ({ data: claims && { claims } }) } }),
}));

const ids = { user: randomUUID(), admin: randomUUID(), noProfile: randomUUID() };
beforeAll(async () => {
  for (const id of Object.values(ids)) await db.execute(sql`insert into auth.users (id, email) values (${id}, ${`${id}@test.invalid`})`);
  await ensureProfile(ids.user);
  await ensureProfile(ids.admin);
  await db.execute(sql`update profiles set role = 'admin' where user_id = ${ids.admin}`);
});
afterAll(async () => {
  for (const id of Object.values(ids)) await db.execute(sql`delete from auth.users where id = ${id}`);
  await db.$client.end();
});

describe("isAdmin", () => {
  it.each([
    ["a signed-out visitor", null, false],
    ["a normal user", "user", false],
    ["someone with no profile", "noProfile", false],
    ["an admin", "admin", true],
  ] as const)("knows whether %s is an admin", async (_, who, expected) => {
    claims = who && { sub: ids[who] };
    expect(await isAdmin()).toBe(expected);
  });
});
