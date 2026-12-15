# Starting the workflows from Supabase's scheduler: build plan

Date: 2026-12-11
Design (approved by the founder 2026-12-11): `docs/superpowers/specs/2026-12-10-supabase-scheduler-design.md`. Read it first; this plan doesn't repeat its reasons.

**Goal.** Supabase Cron starts each GitHub workflow at its time by calling GitHub's start endpoint (`workflow_dispatch`), with a key kept in Vault. The sponsorship check runs four times a day, 2 hours after each collection. GitHub's own `schedule:` lines go after a 2-day trial.

**Shape of the build**
- **One hand-written migration:**
  - switches on `pg_cron` and `pg_net`;
  - adds a `private` schema holding `private.start_workflow(file)`;
  - adds five named cron jobs.
- **One test file,** `src/db/scheduler.db.test.ts`, run on the local test database, inside transactions that are always rolled back.
- **Docs:** the README, the blueprint, the AI check design, and the to-do list.
- **A second, later commit** removes the `schedule:` blocks from the four workflow files.

**Timetable (UTC, from the design)**

| Cron job | Schedule | Command |
|---|---|---|
| `start-register-sync` | `0 5 * * *` | `select private.start_workflow('register-sync.yml')` |
| `start-discovery` | `0 23 * * *` | `select private.start_workflow('discovery.yml')` |
| `start-collection` | `30 */6 * * *` | `select private.start_workflow('collect-jobs.yml')` |
| `start-sponsorship-check` | `30 2-23/6 * * *` (02:30, 08:30, 14:30, 20:30) | `select private.start_workflow('sponsorship-check.yml')` |
| `clean-cron-history` | `45 3 * * *` | `delete from cron.job_run_details where end_time < now() - interval '7 days'` |

**Rules for every task:**
- test first;
- never print, log or commit a real key;
- the tests only ever store the fake key `test-key-not-real`, inside a rolled-back transaction;
- the live database is only ever read, apart from the founder's own migration in Task 6.

## Task 0. Docker (founder)

Open Docker Desktop and leave it running. The tests need the local Supabase.

## Task 1. Check the local copy can run the clock

**Steps:**
1. `supabase start`.
2. On the local database, check `shared_preload_libraries` includes `pg_cron` and `pg_net`, and read `cron.timezone`.
3. In a transaction that is rolled back, run the design's enable statements:
   - `create extension if not exists pg_cron with schema pg_catalog;`
   - the two grants to `postgres` from Supabase's Cron install page;
   - `create extension if not exists pg_net with schema extensions;`
4. Then read `net.http_post`'s argument names and defaults (`\df net.http_post`, or `pg_get_function_arguments`).

**Check:** both extensions can be created locally. Write the `net.http_post` signature and the local `cron.timezone` in the task notes.

**If they can't:** stop and tell the founder. The migration must run cleanly on the local copy first, as the README routine requires.

## Task 2. The failing tests

**File:** create `src/db/scheduler.db.test.ts`. It uses the same `inRollback` pattern as `src/lib/telegram/withdraw.db.test.ts`, with raw SQL through `tx.execute(sql\`...\`)`.

**Tests:**
1. **Queues one correct request when a key is stored:**
   - inside the transaction, store `test-key-not-real` with `vault.create_secret(..., 'github_actions_dispatch_token')`;
   - count the `net.http_request_queue` rows, call `private.start_workflow('collect-jobs.yml')`, then read the new rows.
   - Expect exactly one new row:
     - method POST, to `https://api.github.com/repos/febinthedev/visasponsorjobsuk/actions/workflows/collect-jobs.yml/dispatches`;
     - body `{"ref":"main"}` (read with `convert_from(body, 'utf8')`), compared as JSON;
     - headers `Authorization: Bearer test-key-not-real`, `Accept: application/vnd.github+json`, `X-GitHub-Api-Version: 2022-11-28`, and `User-Agent: visasponsorjobsuk-scheduler`;
     - a timeout of 10000 ms.
2. **Queues nothing without a key:** the queue count is the same before and after the call.
3. **The timetable:** `cron.job` holds exactly the five jobs above, with these names, schedules and commands. Compare after trimming whitespace.
4. **Out of reach of the public API roles.** Inside the transaction, with `set local role anon`, calling `private.start_workflow('collect-jobs.yml')` fails with a permission error. The same goes for `authenticated`.

**Check:** run the file. All four tests fail, because the cron schema or the function doesn't exist, not because of a typo in the test.

## Task 3. The migration

**Steps:**
1. `npm run db:generate -- --custom --name=start_workflows_from_supabase`.
2. **Fill `migration.sql`**, with `--> statement-breakpoint` between statements, as drizzle splits on it. In order:
   - a header comment naming the design;
   - the enable statements and grants from Task 1;
   - `create schema if not exists private;`, then `revoke all on schema private from public, anon, authenticated;`
   - **the function** `private.start_workflow(file text) returns void`, `language plpgsql`:
     - it reads `decrypted_secret` from `vault.decrypted_secrets` where `name = 'github_actions_dispatch_token'`;
     - if there's none, it raises a notice saying nothing was sent, and returns;
     - otherwise it calls `perform net.http_post(...)` with the address, body, headers and timeout from test 1, using the argument names found in Task 1.
     - It never puts the key in a notice or an error.
   - `revoke all on function private.start_workflow(text) from public, anon, authenticated;`
   - the five `select cron.schedule('<name>', '<schedule>', $$<command>$$);` lines from the timetable.
3. `npm run db:local:migrate`, then run the test file. All four pass.
4. `npm run db:local:reset`, which rebuilds from empty, then run the test file again. All four still pass.

**Checks:**
- **Mutation checks,** restoring each afterwards and re-running the file:
  - change `"ref":"main"` to `"ref":"master"`: test 1 fails;
  - `grant usage on schema private to anon` on the local database, then revoke it: test 4 fails;
  - change the check's schedule to `15 * * * *`: test 3 fails.
- **The clock really runs, locally:**
  - schedule a temporary job `tmp-start-check` for every minute, calling `private.start_workflow('collect-jobs.yml')`;
  - wait for one run (watch with Monitor, no sleeps), and confirm `cron.job_run_details` shows it succeeded and the queue gained nothing, since there's no key;
  - then `cron.unschedule('tmp-start-check')`.

## Task 4. Docs

- **`README.md`:**
  - **Schedule (UTC):** Supabase's scheduler starts each workflow, with the new check times. During the trial, GitHub's own schedule still runs too. The **Run workflow** button always works.
  - **A new subsection, "The scheduler's key":**
    - how to create it: fine-grained token, only this repository, Actions: Read and write, no expiration;
    - how to store or replace it: the dashboard's Vault page, name `github_actions_dispatch_token`, never the SQL editor;
    - where to see the jobs: Integrations → Cron;
    - the replies query from design §5, and what the status codes mean;
    - how to roll back: `cron.unschedule('<name>')` for each job.
- **Blueprint:** change its mentions of the "hourly" check to "four times a day". Find them with a search for "hourly" and "every hour".
- **AI check design §9:** one line saying that since this build the check runs four times a day, started by Supabase (link the design). Don't rewrite the section.
- **`docs/TODO.md`:** change the 2026-12-09 "Scheduled runs" item to say the fix is being built (this plan); Task 7 ticks it.
- **`src/lib/telegram/run-report.ts`:** reword the comment "A quiet hourly check sends nothing, so the founder isn't sent 24 reports a day" to fit four runs a day. Comment only.

## Task 5. Final checks and the first handoff

**Steps:**
1. Run `npm test` on the local copy: the full suite.
2. Run `npx tsc --noEmit` and `npm run lint`.
3. `git status`: only the files above plus the new migration folder.

Then give the founder:
```
git add .
git commit -m "Start the workflows from Supabase's scheduler, and run the sponsorship check four times a day"
git push
```

## Task 6. Live set-up (founder)

1. Create the GitHub key (README steps): only this repository, Actions: Read and write, no expiration.
2. Store it on the Supabase dashboard's Vault page as `github_actions_dispatch_token`.
3. Push (Task 5), then `npm run db:migrate`, at a time when no collection is running.
4. Tell Claude the time it ran.

## Task 7. Live checks (Claude, read-only)

**Steps:**
1. **Right after the migration,** with a throwaway script, delete it after use. It prints only job names, schedules and extension versions:
   - `cron.job` on live holds the five jobs;
   - `pg_cron` and `pg_net` are switched on.
2. **After the next timetable entry:**
   - `gh run list` shows a "workflow_dispatch" run of that workflow, started within 5 minutes of its time;
   - `net._http_response` shows a 200 or 204. Print the status code and time only, never headers.
3. **Over 2 days,** compare every timetable entry with the run list. Note any missing or late start in the task notes, with GitHub's reply.

**Check:** every entry started within 5 minutes for 2 days. If any didn't, find out why before Task 8.

## Task 8. Remove GitHub's own schedule

**Steps:**
1. In each of the four workflow files, delete the `schedule:` block and keep `workflow_dispatch`.
2. Update each file's header comment: Supabase starts it at <times> (design link). In `sponsorship-check.yml` the comment also drops "Hourly".
3. Update the README's schedule note (the trial is over), and tick the to-do item.
4. Re-run `npx tsc --noEmit` and `npm run lint`. Check `git diff` shows only those lines.

Then give the founder:
```
git add .
git commit -m "Remove GitHub's own schedule now that Supabase starts the workflows"
git push
```

Then one more day of on-time runs, checked as in Task 7.

## Task notes

**Task 1 (2026-12-12).**
- The local copy matches live:
  - PostgreSQL 17.12;
  - `pg_cron` 1.6.4 and `pg_net` 0.20.4 preloaded, not switched on;
  - Vault 0.3.2 on;
  - `cron.timezone` GMT.
- `postgres` isn't a superuser there either.
- The enable statements and grants ran cleanly as `postgres` inside a rolled-back transaction.
- `net.http_post(url text, body jsonb, params jsonb, headers jsonb, timeout_milliseconds integer DEFAULT 5000)` returns a bigint and is SECURITY DEFINER. Supabase's page says the default timeout is 2000; the installed version says 5000. We pass 10000.
- `cron.schedule(job_name, schedule, command)`.

**Task 2.**
- **Test 4 checks both locks:** the `private` schema and the function's permission, then a refused call.
  - The plan's mutation (`grant usage on schema private to anon`) wouldn't have failed a call-only test, because the function's permission is revoked too.
  - The refused call is read from Drizzle's `cause.code` (42501, Postgres's "permission denied"). Drizzle wraps the database's error, so its message only says "Failed query".
- **A fifth header, `Content-Type: application/json`:** passing our own headers replaces pg_net's default, which is that header.
- All 5 tests failed first for the right reason: the `net` and `private` schemas and `cron.job` didn't exist.

**Task 3.**
- The function sets `search_path = ''` and names every schema in full.
- All 5 tests pass after `db:local:migrate`, and again after `db:local:reset` (rebuilt from empty).
- **Mutation checks, each restored afterwards:**
  - `"ref": "master"` broke test 1 only;
  - anon given the `private` schema broke test 4 (anon) only;
  - authenticated given the function broke test 4 (authenticated) only;
  - the check moved to `15 * * * *` broke test 3 only.
- **The clock fired locally:**
  - a temporary every-minute job ran at 19:51:00 UTC and succeeded;
  - the request queue stayed at 0, because there's no key;
  - the job and its history were removed.
- The five real jobs also fire on the local copy whenever it's running. Without a key they send nothing.
- **Found in the pg_net docs ("Permissions"):**
  - by default `anon` and `authenticated` can read `net.http_request_queue`, where a start request holds the key in its header until it's sent (a fraction of a second);
  - Supabase's view is that this isn't reachable: `net` isn't exposed by the Data API, and both roles can't log in;
  - **it can't be locked by us:** `supabase_admin` owns the queue and granted it to `PUBLIC`, so `revoke … from public` as `postgres` changes nothing ("no privileges could be revoked"; tried in a rolled-back transaction);
  - **checked on the local copy instead:**
    - `anon` and `authenticated` can't log in;
    - nothing in `public` or `graphql_public` reads `net`;
    - Vault is closed to both roles;
    - the logs can't hold the key: `auto_explain.log_nested_statements` is off, `log_min_duration_statement` is -1, `pgaudit.log` is none, and no parameters are logged on error.
  - A read of the same settings on live was blocked (no permission given), so the founder checks the Data API's exposed schemas in the dashboard.

**Task 7.**
- **Set-up (2026-12-12):** pushed as d2c79cc at 21:01 UTC, migrated just after. On live: `pg_cron` 1.6.4 and `pg_net` 0.20.4 on, the five jobs active, the key in Vault.
- **Day 1 (12-12 23:00 to 12-13 21:07 UTC): every entry on time.**
  - 11 of 11 cron runs succeeded, each within 0.2 s of its time: discovery 23:00; collection 00:30, 06:30, 12:30, 18:30; check 02:30, 08:30, 14:30, 20:30; register sync 05:00; history clean-up 03:45.
  - For each of the 10 starts, GitHub created a "workflow_dispatch" run within 1 second, and all 10 completed successfully.
  - Supabase keeps GitHub's replies only 6 hours: the two still held (18:30, 20:30) are 204. The earlier ones are gone, but each has its matching run. Nothing was left queued.
  - **GitHub's own schedule in the same window:** 4 runs, all late (collection 04:46, check 09:39, discovery 09:51, register sync 19:41), all successful. No harm from the overlap.
- **Day 2 (12-13 23:00 to 12-14 22:00 UTC): every entry on time again.**
  - 11 of 11 cron runs succeeded, each within 0.2 s of its time.
  - The 10 "workflow_dispatch" runs were each created within 1 second and all completed successfully. Across the whole trial, no cron run failed.
  - The replies still held (18:30, 20:30) are 204, and nothing is left queued.
  - **GitHub's own schedule:** 6 late runs, all successful: collection 22:02, 14:40; check 01:52, 17:18; discovery 10:22; register sync 21:57.
  - **The last start of the trial,** discovery at 23:00 on 12-14: run created 23:00:01, completed successfully.
- **After the trial (12-15, checked 18:44 UTC):** the 8 starts from 00:30 to 18:30 were on time too. 7 completed successfully; the 18:30 collection was still running.

**Task 8 (2026-12-15, on the founder's go).**
- The `schedule:` blocks are gone from the four workflow files; `workflow_dispatch` stays. Each header comment gives its times and the design.
- Nothing depended on GitHub's schedule: discovery's `source` and `minutes` fall back to `guess` and 330, which Supabase's starts already use.
- The README's trial sentence is gone, and the to-do item is ticked.
- **Beyond the plan's list:** four code comments that still called the check "hourly" (`channel.ts`, `channel.db.test.ts`, `run-report.test.ts`), as the design's builder list asks. Comments only.
- **Still to do:** one more day of on-time starts after the push.
