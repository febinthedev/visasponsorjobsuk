import postgres from "postgres";
import type { TestProject } from "vitest/node";
import { assertLocalDatabase, localDatabaseHint } from "./local-database";

// Runs once before the tests. If the local Supabase isn't running, says how to start it. A down
// database never stops the run: the database tests then fail with connection errors, and the rest
// still run. An address off this machine does stop it, before anything connects.
export default async function checkLocalDatabase(project: TestProject) {
  const { env } = project.config;
  assertLocalDatabase(env);
  const client = postgres(env.DIRECT_DATABASE_URL!, { max: 1, connect_timeout: 2, onnotice: () => {} });
  try {
    await client`select 1`;
  } catch {
    console.warn(`\nThe local Supabase isn't reachable, so the database tests will fail: ${localDatabaseHint()}.\n`);
  } finally {
    await client.end({ timeout: 1 }).catch(() => {});
  }
}
