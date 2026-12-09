# Local test database: design

Date: 2026-12-08
Status: approved by the founder 2026-12-08; built 2026-12-09. Build plan: `docs/superpowers/plans/2026-12-08-local-test-database.md`

Labels used in this document:
- **(Founder)**: the founder decided it.
- **(Call)**: Claude's call. The founder can overrule it.

## 1. Why

The database tests run against the live Supabase database. Today 12 test files connect using the addresses in `.env.local`: the 10 `*.db.test.ts` files, `src/db/index.test.ts` and `src/lib/auth/profile.test.ts`. Each test writes inside a transaction and rolls it back, so no data is left behind. Even so, on 2026-12-08 this caused three problems:

- **The disk filled.** Rolled-back writes still go into Postgres's write-ahead log (WAL). Some tests start by "setting aside" every matching live row, such as all ~2,950 posted jobs. A full run wrote about 300 MB of WAL. After about four runs, WAL had grown from 1.1 GB to 2.3 GB, and disk use reached 95% of what was then about 2 GB. Supabase made the database read-only from about 21:40 to 21:53 UTC, until the disk was grown to 8 GB.
- **Tests deadlocked.** Test files running side by side locked the same live rows in different orders; 22 deadlocks gave 22 failures. Running files one at a time (`fileParallelism: false`, added the same day) stops the deadlocks, but the tests still lock live rows.
- **Live runs are at risk.** While a test holds those locks, a live Sponsorship check or collection that needs the same rows waits, and Postgres may stop it as a deadlock.

The founder asked for a separate test database. **(Founder, 2026-12-08)**

## 2. The change in one paragraph

The tests run against a local copy of Supabase on the founder's Mac. It is empty and has the same tables, built from the project's own migration files. A safety lock stops the tests from running against any database that isn't on the Mac itself. The website, the scripts and the GitHub workflows keep using the live database exactly as now. The same local copy is also where each new migration is tried before it is run on the live database.

## 3. Goals, non-goals, anti-goals

**Goals**
- No test ever reads or writes the live database. **(Founder)**
- A safety lock enforces this, so a mistake in settings can't undo it. **(Founder, 2026-12-08: approved as described)**
- The full test suite passes against the local copy.
- The local tables always match the live ones, because both are built from the same migration files in `drizzle/`.
- A new migration can be run on the local copy, with the tests, before the founder runs it on the live database. **(Founder, 2026-12-08: approved as described)**
- The founder can look at the local test database in Supabase Studio. **(Founder: asked for Studio)**

**Non-goals (for now)**
- Running the website or scripts against local data. Day-to-day work keeps reading live data. Revisit when premium (sign-ups, payments) arrives. **(Founder, 2026-12-08)**
- Copying live data to the Mac. The copy would include users' accounts. **(Founder, 2026-12-08)**
- Running the tests on GitHub when code is pushed. **(Founder, 2026-12-08: "not included for now")**
- Rewriting the tests' own set-up code. **(Call)**

**Anti-goals: these would make it a failure even if the tests pass**
- Any change to how the live site, the scripts or the GitHub workflows reach the live database.
- A setup that adds downloads or steps to the production workflows' `npm ci`. That is a new way for collection or the check to fail. **(Call)**
- Database tests that quietly skip when the local copy isn't running. Skipping would hide breakage. **(Founder, 2026-12-08: approved as described)**
- Tools that need a paid licence, or that bring licence questions for a business. The founder wants no legal issues. **(Founder)**
- The Supabase command-line tool linked to the live project. No CLI command should be able to change it. **(Call)**

## 4. Constraints and facts (checked 2026-12-08)

- **The founder's Mac:** Apple M5, 16 GB of memory, 327 GB free, Homebrew installed. Docker, the Supabase CLI and psql are not installed.
- **The migrations need Supabase, not plain Postgres.** They are made by drizzle-kit (`drizzle.config.ts`, 12 files in `drizzle/`) and reference `"auth"."users"`, Supabase's user accounts table: `profiles.user_id` points at it. 13 tables have row-level security turned on. A local Supabase has the `auth` schema and its roles built in.
- **The migrations' database address:** `drizzle.config.ts` loads `.env.local` and uses `DIRECT_DATABASE_URL`. dotenv doesn't overwrite a variable that is already set, so a value set before the command wins.
- **What the tests read:** `vitest.config.mts` loads `.env.local`. The tests use only `DATABASE_URL`, through `src/db/index.ts`, and `DIRECT_DATABASE_URL`, in `src/db/index.test.ts`.
- **Git ignores `.env*`.** The comment in `.gitignore` allows opting a file in.
- **Supabase CLI (docs read 2026-12-08):**
  - Version 3 (2026-11-04) works on the local copy by default and asks before it changes a hosted project.
  - `supabase init` creates a `supabase/` folder with a config file. `supabase start` runs the local copy in Docker, and `supabase stop` stops it.
  - Local addresses: database `postgresql://postgres:postgres@127.0.0.1:54322/postgres`; Studio `http://127.0.0.1:54323`.
  - With the default ports, only one local Supabase project runs on a Mac at a time.
  - Install it with Homebrew (`brew install supabase/tap/supabase`, a global command) or as a project dev dependency.
- **Container tools (checked 2026-12-08):**
  - Docker Desktop is free for businesses under 250 staff and under $10M yearly revenue.
  - OrbStack, which Supabase now recommends on Macs, needs a paid licence for business use: $8 per user per month.
  - Supabase's no-Docker "native runtime" runs on Apple silicon, but its `supabase stack` commands are experimental, and their flags can change between releases.

## 5. How it works

**Tools. (Call)**
- **Docker Desktop:** free for this business and it's Supabase's default runtime. OrbStack was ruled out by its licence, and the native runtime because it's experimental.
- **The Supabase CLI, installed with Homebrew:** a dev dependency would make every production workflow's `npm ci` download the CLI too, which would break the anti-goal above. The cost is that the CLI version isn't pinned in the project; the README records the version used.

**The local Supabase.**
- `supabase init` runs once, and the `supabase/` folder is committed, apart from the local temp files the CLI tells git to ignore.
- The project is never linked to the live Supabase project: no `supabase link`. **(Call)**
- Services the tests and Studio don't need may be turned off in the config to save memory, if Supabase's config allows it. **(Call; left to the builder)**

**Building the tables.**
- One command builds the local tables: it runs drizzle-kit's migrate with `DIRECT_DATABASE_URL` set to the local address, so `.env.local` is never read for it. **(Call)**
- One command wipes the local copy and builds it again. That rebuild is how the local copy is kept in step after any change.
- The commands are npm scripts with names like `db:local:migrate` and `db:local:reset`. Their exact names are the builder's choice.

**How the tests find the database.**
- `vitest.config.mts` stops loading `.env.local`. **(Call)**
- The tests get both addresses (`DATABASE_URL`, `DIRECT_DATABASE_URL`) from the project. The value is Supabase's fixed local address, which is no secret. Whether it lives in the Vitest config or in a committed `.env.test` is the builder's choice.

**The safety lock.**
- Before any test file runs, a check reads both addresses. If either one's host isn't `127.0.0.1` or `localhost`, it stops the whole run, with a message that names the variable but never prints its value.
- The check is a small function with its own unit test (TDD). The test covers a local address, which passes, plus a Supabase pooler address, a missing value and an address that can't be read, which all fail.

**When the local copy isn't running.**
- The database tests fail. The first failure message says to start it: `supabase start`, then the build command if the tables are missing. Nothing is skipped. **(Founder: approved as described)**

**The connection tests.**
- `src/db/index.test.ts` and `src/db/index.db.test.ts` guard the live app's link to Supabase's transaction pooler. On 2026-11-30, queries stalled when pipelined on one connection.
- If the local Supabase can run its connection pooler, the tests' `DATABASE_URL` goes through it, as the live app does, and these tests keep their meaning. If it can't, they connect directly, and the design notes in the README that the pooler stall is no longer re-tested. **(Call; left to the builder to check)**

**Trying migrations first.** The new routine:
1. `npm run db:generate`.
2. Build it on the local copy.
3. Run the full suite.
4. Only then does the founder run `npm run db:migrate` on the live database, as now.

The README describes it. Nothing stops the founder from skipping a step; it's a habit, not a lock. **(Call)**

**Left as they are. (Call)**
- The tests' "set aside live rows" set-up code is harmless on an empty database.
- `fileParallelism: false`: the local database is fast, so running one file at a time costs little. It also rules out the deadlocks for good. Its comment is updated to say why it stays.

## 6. What the founder does

**Once:**
1. Install Docker Desktop and start it. It's a Mac app; installing it needs the founder's password and agreement to its terms.
2. Approve the CLI install. The builder runs `brew install supabase/tap/supabase` with the founder's OK.
3. Start the local Supabase and build the tables. Each is one command, listed in the README.

**Day to day:**
- Start the local Supabase before running tests, and stop it afterwards if memory is needed.
- Open Studio at `http://127.0.0.1:54323` to look at the test database. It's empty except while a test is running.

## 7. Testing and acceptance

- The safety lock is built test-first (section 5).
- Every test file passes against the local copy with `npm test`.
- **The live database is untouched:** during a quiet minute with no workflow running, the live WAL position (`pg_current_wal_lsn()`, read-only) is the same before and after a full test run.
- **A wrong setting is caught:** pointing `DATABASE_URL` at a non-local host stops the run before any test file starts. This is checked once by hand, with a made-up host, never the real live address.
- Any test that turns out to need live data is fixed to seed its own rows. Each one is noted in the plan as it's found.

## 8. Rollout

1. The founder installs Docker Desktop.
2. Build the change: the CLI install, `supabase init`, the scripts, the Vitest settings, the safety lock and the README.
3. Start the local copy, build the tables, run the full suite and fix anything that assumed live data.
4. Run the live WAL check (section 7).
5. The founder commits and pushes. Nothing in the GitHub workflows changes.

## 9. Left to the builder

- Where the local addresses live (the Vitest config or a committed `.env.test`), and where the safety lock runs (a Vitest setup file, or the config itself).
- The npm script names.
- Which Supabase services to turn off, and how, if the config allows it.
- Whether the local pooler can be used for the connection tests (section 5).
- The wording of the README section and of the "start the local Supabase" message.

**Settled when built (2026-12-09):**
- **Addresses:** written out in `vitest.config.mts` (`test.env`), both direct on port 54322. They aren't imported from project code, because Vite warns about config files importing the project's TypeScript.
- **Safety lock:** `src/test/local-database.ts`. It runs in a setup file before every test file, and in the global setup before its one connection check. The host must be exactly `127.0.0.1` or `localhost`. An address in the shell can't redirect the tests: `test.env` wins.
- **Scripts:** `db:local:migrate` and `db:local:reset`.
- **Services off:** realtime, storage, edge functions, analytics, the email catcher and the pooler, in `supabase/config.jsonc`. The copy uses about 700 MB.
- **Pooler:** tried and switched off. The local pooler (Supavisor 2.10.3) reproduced neither live pooler problem: the 2026-11-30 stall (not even with a 3-connection pool), and prepared statements (it accepts them). The README says the tests no longer re-check them.
- **Measured:** the full suite (858 tests) takes 9 s locally, against about 2.5 minutes on the live database. The live change log moved 0 bytes during a full run.

## 10. Later

- **Run the site against local data** when premium (sign-ups, payments) is built. Testing payment changes on live data is risky.
- **Run the tests on GitHub** for every push. The Supabase CLI can start a local copy in a GitHub Actions job.
- **Revisit OrbStack or the native runtime** if their licence or status changes.
- **Future projects** use the same pattern: one local Supabase per project on the Mac, and the live project in Supabase's cloud. **(Founder asked; recommended 2026-12-08)**
