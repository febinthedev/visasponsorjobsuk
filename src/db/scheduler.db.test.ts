import { afterAll, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@/db";

// Supabase's scheduler starts the GitHub workflows (docs/superpowers/specs/2026-12-10-supabase-scheduler-design.md).
// Everything that queues a request runs in a transaction that is always rolled back: pg_net only
// sends a queued request after its transaction commits, so nothing here ever reaches GitHub.

vi.setConfig({ testTimeout: 60_000 });

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
class Rollback extends Error {}
async function inRollback(fn: (tx: Tx) => Promise<void>) {
  await expect(
    db.transaction(async (tx) => {
      await fn(tx);
      throw new Rollback();
    }),
  ).rejects.toBeInstanceOf(Rollback);
}

afterAll(async () => {
  await db.$client.end();
});

const KEY_NAME = "github_actions_dispatch_token";

type Queued = { id: string; method: string; url: string; headers: Record<string, string>; body: string; timeout_milliseconds: number };
function queue(tx: Tx) {
  return tx.execute<Queued>(
    sql`select id, method, url, headers, convert_from(body, 'utf8') as body, timeout_milliseconds from net.http_request_queue order by id`,
  );
}

describe("private.start_workflow", () => {
  it("queues one start request to GitHub when the key is stored", async () => {
    await inRollback(async (tx) => {
      await tx.execute(sql`select vault.create_secret('test-key-not-real', ${KEY_NAME})`);
      const before = new Set((await queue(tx)).map((r) => r.id));
      await tx.execute(sql`select private.start_workflow('collect-jobs.yml')`);
      const added = (await queue(tx)).filter((r) => !before.has(r.id));

      expect(added).toHaveLength(1);
      const [r] = added;
      expect(r.method).toBe("POST");
      expect(r.url).toBe("https://api.github.com/repos/febinthedev/visasponsorjobsuk/actions/workflows/collect-jobs.yml/dispatches");
      expect(JSON.parse(r.body)).toEqual({ ref: "main" });
      expect(r.headers).toEqual({
        Authorization: "Bearer test-key-not-real",
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "visasponsorjobsuk-scheduler",
        "Content-Type": "application/json",
      });
      expect(r.timeout_milliseconds).toBe(10_000);
    });
  });

  it("queues nothing when no key is stored", async () => {
    await inRollback(async (tx) => {
      await tx.execute(sql`delete from vault.secrets where name = ${KEY_NAME}`);
      const before = (await queue(tx)).length;
      await tx.execute(sql`select private.start_workflow('collect-jobs.yml')`);
      expect((await queue(tx)).length).toBe(before);
    });
  });

  // The website's public API runs as these roles: they must not be able to start the workflows.
  it.each(["anon", "authenticated"])("is out of reach of the %s role", async (role) => {
    const [access] = await db.execute<{ schema_usage: boolean; can_execute: boolean }>(
      sql`select has_schema_privilege(${role}, 'private', 'usage') as schema_usage,
                 has_function_privilege(${role}, 'private.start_workflow(text)', 'execute') as can_execute`,
    );
    expect(access).toEqual({ schema_usage: false, can_execute: false });

    await inRollback(async (tx) => {
      await tx.execute(sql.raw(`set local role ${role}`));
      // Drizzle wraps the database's error; 42501 is Postgres's "permission denied".
      await expect(tx.execute(sql`select private.start_workflow('collect-jobs.yml')`)).rejects.toMatchObject({ cause: { code: "42501" } });
    });
  });
});

describe("the timetable (UTC)", () => {
  it("holds exactly the five scheduler jobs", async () => {
    const jobs = await db.execute<{ jobname: string; schedule: string; command: string }>(
      sql`select jobname, schedule, trim(command) as command from cron.job order by jobname`,
    );
    expect(jobs.map((j) => ({ ...j }))).toEqual([
      { jobname: "clean-cron-history", schedule: "45 3 * * *", command: "delete from cron.job_run_details where end_time < now() - interval '7 days'" },
      { jobname: "start-collection", schedule: "30 */6 * * *", command: "select private.start_workflow('collect-jobs.yml')" },
      { jobname: "start-discovery", schedule: "0 23 * * *", command: "select private.start_workflow('discovery.yml')" },
      { jobname: "start-register-sync", schedule: "0 5 * * *", command: "select private.start_workflow('register-sync.yml')" },
      { jobname: "start-sponsorship-check", schedule: "30 2-23/6 * * *", command: "select private.start_workflow('sponsorship-check.yml')" },
    ]);
  });
});
