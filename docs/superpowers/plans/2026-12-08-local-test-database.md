# Local test database: build plan

Date: 2026-12-08
Design (approved by the founder 2026-12-08): `docs/superpowers/specs/2026-12-08-local-test-database-design.md`. Read it first; this plan doesn't repeat its reasons.

**Goal.** Every test runs against an empty local Supabase on the founder's Mac, never the live database. A safety lock refuses any non-local address. The website, scripts and GitHub workflows are unchanged.

**Shape of the build**
- **Local Supabase:** a `supabase/` folder (from `supabase init`), run in Docker Desktop by the Supabase CLI, which is installed with Homebrew. It is never linked to the live project.
- **Two npm scripts:**
  - `db:local:migrate` builds the local tables from `drizzle/`;
  - `db:local:reset` wipes the local copy and builds it again.
- **`src/test/local-database.ts`:**
  - exports the local addresses;
  - exports `assertLocalDatabase(env)`, the safety lock;
  - exports `localDatabaseHint()`, the "start the local Supabase" message.
- **`src/test/setup.ts`:** runs the lock before each test file. It is a Vitest setup file.
- **`src/test/global-setup.ts`:** runs once before the whole run. If the local database can't be reached, it prints the start instructions. It doesn't stop the run, so non-database tests still run and database tests fail rather than skip.
- **`vitest.config.mts`:**
  - stops loading `.env.local`;
  - gives the tests the local addresses;
  - registers both setup files.

**Rules for every task**
- **Test first for code:** write the test, see it fail for the expected reason, write the least code that passes, and run it again. Config and setup steps have no unit test; each one's check is written in its task.
- **Never read, print or edit `.env.local`.** The founder edits it.
- **Never point a test at the live database while building this.** Until Task 4 is done, run only test files that don't use the database. The 12 database test files are listed in the design, §1.
- **Never run `supabase link`,** and never use any CLI command that takes a project reference or touches the hosted project.
- **Install nothing beyond Task 1's CLI.** Add no npm dependencies.
- **Don't commit or push until Task 9.** The founder commits and pushes once, at the end.
- **Delete throwaway files** (scratch scripts, backups) when a task ends.

---

## Task 0. Docker Desktop (founder)

The founder:
1. Installs Docker Desktop for Mac (Apple silicon) from docker.com.
2. Opens it, accepts the terms, and waits for "Engine running".
3. Tells Claude it's running.

**Check:** `docker info --format '{{.ServerVersion}}'` prints a version.

**Stop here until the founder confirms.**

## Task 1. Supabase CLI and the local project

**Files:** creates `supabase/` (the config file, plus the `.gitignore` the CLI writes).

**Steps:**
1. Install the CLI. Ask the founder's OK first, even though the plan is approved; it installs software on their Mac. Then run `brew install supabase/tap/supabase` and record `supabase --version` for the README (Task 8).
2. Read `supabase --help`, `supabase init --help` and `supabase start --help` before using them. CLI v3 changed commands (changelog, 2026-11-04).
3. Run `supabase init` from the repo root. Answer its prompts, if any, with the defaults that add no editor or Deno settings. If it prompts and can't be answered here, use its flags to skip the prompts. Never use `--force` on an existing folder.
4. **Turn off what isn't needed,** if the config or a `start` flag allows it: realtime, storage, edge functions, analytics/logs, the email-testing server and the image proxy. Keep Postgres, Auth (it creates `auth.users`), and whatever Studio needs to work at `http://127.0.0.1:54323`. Note which services are off and how, in a comment in the config file.
5. Run `supabase start`.

**Check:**
- `supabase status` shows the database at `127.0.0.1:54322` and Studio at `http://127.0.0.1:54323`.
- Studio opens.
- `docker stats --no-stream` shows the stack's total memory; note it for the README.

## Task 2. Build the local tables

**Files:** `package.json` (two scripts).

```json
"db:local:migrate": "DIRECT_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres drizzle-kit migrate",
"db:local:reset": "supabase db reset && npm run db:local:migrate"
```

`drizzle.config.ts` loads `.env.local` with dotenv, which doesn't overwrite a variable that's already set. So the address on the command line wins, and `.env.local`'s `DIRECT_DATABASE_URL` isn't used.
- **First, confirm that,** without reading `.env.local`: run `DIRECT_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres npx drizzle-kit migrate` and check, in Step 2, that the tables appear locally.
- **If anything suggests drizzle-kit used another address, stop.** Don't run it again; tell the founder.
- **Check `supabase db reset --help` before adding the reset script.** It must target the local copy (CLI v3 does by default), and it must not need a project reference.

**Steps:**
1. Run `npm run db:local:migrate`.
2. Check, locally, with `psql` through `docker exec` into the database container, or with Studio's SQL editor:
   - `select count(*) from drizzle.__drizzle_migrations` returns 12 (the files in `drizzle/`);
   - the public tables match `src/db/schema.ts`: jobs, sponsors, job_sources, runs, sponsorship_checks, profiles and the rest;
   - `auth.users` exists.
3. Run `npm run db:local:reset`, then repeat check 2. The rebuild works from empty.

## Task 3. The safety lock (test first)

**Files:** create `src/test/local-database.ts` and `src/test/local-database.test.ts`.

**Step 1: failing tests** (`local-database.test.ts`). Cases for `assertLocalDatabase(env)`, where `env` has `DATABASE_URL` and `DIRECT_DATABASE_URL`:
- **Passes:** both addresses on `127.0.0.1` (the local addresses the module exports).
- **Passes:** both addresses on `localhost`.
- **Throws:** either address on a Supabase pooler host. Use a made-up project, e.g. `postgresql://postgres.abcd:pw@aws-0-eu-west-1.pooler.supabase.com:6543/postgres`.
  - The error names the variable (`DATABASE_URL`).
  - The error contains neither the password nor the host. Check that `pw` and `supabase.com` aren't in the message.
- **Throws:** a missing value, naming the variable.
- **Throws:** a value that isn't a valid URL, naming the variable.
- **Throws:** a host that only starts with "localhost", e.g. `localhost.evil.example`. The host must match exactly.

Also test `localDatabaseHint()`: it mentions `supabase start` and `npm run db:local:migrate`.

Run `npx vitest run src/test/local-database.test.ts`. It fails because the module doesn't exist.

**Step 2: code.** Parse each value with `new URL()` and compare `hostname` exactly against `127.0.0.1` and `localhost`. Throw an `Error` whose message names the variable and says the tests only run against the local Supabase. Export:
- `LOCAL_DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres"`;
- the app address, which is the same unless Task 5 changes it;
- `localDatabaseHint()`.

**Step 3:** run the file again: green. **Mutation check:** loosen the host check to `startsWith("localhost")`. The `localhost.evil.example` test must fail. Then restore the code.

## Task 4. Point Vitest at the local copy

**Files:** `vitest.config.mts`; create `src/test/setup.ts` and `src/test/global-setup.ts`.

**Steps:**
1. In `vitest.config.mts`:
   - remove `config({ path: ".env.local", quiet: true })` and the `dotenv` import;
   - set `test.env` to the local `DATABASE_URL` and `DIRECT_DATABASE_URL`, imported from `src/test/local-database.ts`;
   - add `setupFiles: ["./src/test/setup.ts"]` and `globalSetup: ["./src/test/global-setup.ts"]`;
   - keep `fileParallelism: false`, with its comment rewritten to say why it stays: "the database tests set up shared rows; one file at a time rules out deadlocks, and costs little on a local database".
2. `src/test/setup.ts`: calls `assertLocalDatabase(process.env)`, so it checks the values the tests actually use.
3. `src/test/global-setup.ts`: tries one connection to the local database address with a 2-second timeout, using `postgres` with `max: 1`, then closes it. If it fails, it prints `localDatabaseHint()` with `console.warn`. It never throws.
4. If a non-database test turns out to need another variable that `.env.local` used to supply, add a local or dummy value to `test.env`. Never use a live one. Note each in the task notes.

**Checks:**
- With the local Supabase running, `npx vitest run src/lib/telegram/withdraw.db.test.ts` passes. This is the first database test run against the local copy.
- **Wrong-host check:** temporarily set the `test.env` `DATABASE_URL` to `postgresql://x:y@db.example.invalid:5432/postgres` and run the same file. Every test file stops with the lock's error before any test runs, and nothing tries to connect. Then restore the config. Never use the real live address for this check.
- **Stopped-stack check:** run `supabase stop`, then `npx vitest run src/lib/telegram/run-report.test.ts src/lib/telegram/withdraw.db.test.ts`. The hint is printed, `run-report` passes, and `withdraw.db` fails with a connection error. Nothing is skipped. Then run `supabase start`.

## Task 5. The connection tests and the local pooler

`src/db/index.db.test.ts` and `src/db/index.test.ts` guard the live app's link to Supabase's transaction pooler (the stall found 2026-11-30).

**Steps:**
1. Check the local config, Supabase's local development docs and `supabase status` for a local connection pooler (Supavisor).
2. **If one can be turned on:**
   - turn it on;
   - set the tests' `DATABASE_URL` to its address, keeping `DIRECT_DATABASE_URL` on port 54322;
   - extend the lock's tests if the address format differs, e.g. a different port or user name.

   **Check:** both connection tests pass through it.
3. **If not:** leave both addresses direct. In the README (Task 8), note that the 2026-11-30 pooler stall is no longer re-tested, because the tests don't go through Supabase's pooler. Both tests must still pass.

Write which way it went in the task notes.

## Task 6. Full suite on the local copy

**Steps:**
1. Run `npm run db:local:reset`, then `npm test`.
2. Fix each failure that comes from the database being empty instead of live: a test that counted on real rows existing. Make it seed its own rows in its transaction, as the other tests do.
   - Don't change what a test checks, only its set-up.
   - Write each one in the task notes, with the reason.
3. Run `npm test` again until it is fully green. Record the count and the time; it was 850 tests on 2026-12-08.

The tests' "set aside live rows" set-up lines stay (design §5).

## Task 7. Check the live database is untouched

**Steps:**
1. Pick a quiet minute: no GitHub workflow running (`gh run list --limit 5`).
2. Read the live WAL position, read-only: a throwaway script run with `npx tsx --env-file-if-exists=.env.local`, printing only `pg_current_wal_lsn()`, never the address.
3. Run `npm test`.
4. Read the live WAL position again.

**Pass:** the position is unchanged.
- **If it moved, find out why before going on.** Check `runs` for a new row, and `gh run list`. A real site visitor signing in can write a little.
- **If the tests could have caused it, stop and tell the founder.**

Delete the throwaway script.

## Task 8. Docs

**`README.md`:**
- **Setup:**
  - Docker Desktop;
  - the CLI install, with the version from Task 1;
  - `supabase start`, then `npm run db:local:migrate`;
  - Studio's address;
  - `supabase stop` when done;
  - the stack's memory, from Task 1.
- **The `.env.local` table:** `DIRECT_DATABASE_URL` is for migrations only; the tests no longer use `.env.local`.
- **Commands:**
  - `npm test`: "runs against the local Supabase; it refuses any other database";
  - the two new scripts;
  - `npm run db:studio` opens the live database through drizzle-kit, while Supabase Studio at `127.0.0.1:54323` shows the local copy.
- **New migration routine:**
  1. `db:generate`;
  2. `db:local:migrate`;
  3. `npm test`;
  4. then the founder runs `db:migrate` on live.
- **The pooler note from Task 5,** if it applies.

**Design** (`2026-12-08-local-test-database-design.md`):
- set Status to "approved 2026-12-08; built <date>";
- add the builder's calls from §9 as settled.

**Blueprint:** no change; it doesn't describe how tests run. Check this with a search for "test" in its development section before skipping.

## Task 9. Final check and handoff

**Steps:**
1. `npm test` (local; full suite) is green.
2. `npx tsc --noEmit` exits 0, and `npm run lint` exits 0.
3. `git status`: only the files this plan names are changed or added (`supabase/`, `package.json`, `vitest.config.mts`, `src/test/*`, `README.md`, the design, this plan). There are no throwaway files and no `.env*`.
4. Give the founder:

```
git add .
git commit -m "Run the tests against a local Supabase instead of the live database"
git push
```

Nothing in `.github/workflows/` changes, so the live runs carry on as before.

## Task notes (built 2026-12-09)

- **Task 4:** the addresses are written out in `vitest.config.mts`, not imported from `src/test/local-database.ts`, because Vite warned that config files importing the project's TypeScript will stop working. The global setup reads them from the resolved config and runs the lock before connecting. No non-database test needed another variable.
- **Task 5:** the local pooler runs (user `postgres.pooler-dev`, port 54329), but it reproduced neither live pooler problem. With `max_pipeline: 1` removed, the stall test still passed, even with a 3-connection pool. With `prepare: false` removed, every test still passed. So it's switched off, both addresses are direct, and the README says so.
- **Task 6:** no test needed live data. Three test comments that said the tests run on the real tables now say they used to.
- **Task 7:** the live change log moved 0 bytes over 20 quiet seconds, and 0 bytes during a full run.
