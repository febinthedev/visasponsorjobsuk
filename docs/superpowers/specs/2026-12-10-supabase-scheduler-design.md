# Starting the workflows from Supabase's scheduler: design

Date: 2026-12-10
Status: approved by the founder 2026-12-11. Build plan: `docs/superpowers/plans/2026-12-11-supabase-scheduler.md`

Labels used in this document:
- **(Founder)**: the founder decided it.
- **(Call)**: Claude's call. The founder can overrule it.

## 1. Why

GitHub's own schedule has stopped starting the workflows on time. **(Measured 2026-12-10)**

- **Before:** until 5 December, both daily workflows started 30 to 55 minutes late, every day. That's normal for GitHub.
- **Since 6–7 December:** the delay jumped and keeps growing. Register sync ran 11h37 late on 12-07, 13h39 on 12-09 and 15h32 on 12-10. Discovery ran 11h58 late on 12-09.
- **Most runs never start.** On 12-10, GitHub ran 1 of the 4 collections (03:27) and 1 of the 24 hourly checks (05:41). The missing runs didn't fail and weren't cancelled; GitHub never created them.
- **Nothing on our side explains it:**
  - all four workflows are active, and Actions is enabled;
  - the default branch is `main`, and the founder's push on 12-09 didn't reset the schedule;
  - no workflow file changed between 11-17 and 12-08.
  - GitHub's status page shows two Actions incidents (12-07, 12-10), each under an hour, and the delay started before the first. GitHub documents that scheduled runs may be delayed or dropped under load.
- **Runs started on request are not affected.** All 6 manual runs so far started in the same second they were requested.
- **The cost:** 17 hours without a collection on 12-10. New jobs, and closed jobs, are that far behind on the site and in the channel.
- **The trigger to act:** the to-do list said to act when collections fall below about one a day. That point has been reached.

The founder approved this approach after reading how it works, on 2026-12-10. **(Founder)**

## 2. The change in one paragraph

Supabase's built-in scheduler, Supabase Cron (the `pg_cron` extension), becomes the clock. At each time on the timetable, it calls a small database function. The function sends one web request to GitHub's API, through Supabase's `pg_net` extension, saying "start this workflow on `main`". The request is the same one the **Run workflow** button sends (a `workflow_dispatch` event). The GitHub key it needs is kept encrypted in Supabase Vault. Everything after the start stays as it is: the same workflows, code, GitHub secrets, Telegram reports, and rules that stop two runs at once. GitHub's own `schedule:` lines are removed once the new clock has proved itself.

## 3. Goals, non-goals, anti-goals

**Goals**
- Each workflow starts within a few minutes of its time, every time. **(Founder: the approach)**
- The founder can see the timetable and its history in the Supabase dashboard (**Integrations → Cron**). **(Call)**
- The sponsorship check runs after each collection instead of every hour (section 5). **(Founder, 2026-12-10: D1)**

**Non-goals**
- Changing what any workflow does, or its time limits.
- Moving the workflows off GitHub Actions.
- An alarm when GitHub refuses a start request. **(Founder, 2026-12-10: D3)** See section 10.

**Anti-goals: these would defeat it even if it works**
- **The key leaving Vault:** printed, logged, committed, or stored anywhere else. The founder creates and stores it; Claude never sees it. **(Founder's standing rule on secrets)**
- **The start function callable from the website's public API.** Anyone could then start the workflows.
- **A test or the local test database sending a real request to GitHub.**
- **Two clocks for the same run for longer than the trial,** which would start runs twice.

## 4. Constraints and facts (checked 2026-12-10)

- **The live project** has `pg_cron` 1.6.4 and `pg_net` 0.20.4 available and preloaded, but not yet switched on. Vault (`supabase_vault` 0.3.2) is already on.
- **Time zone:** `cron.timezone` is GMT on the live project, the same as UTC, so the times stay as they are now. Like today, they move an hour against UK clock time in summer.
- **Supabase Cron** records every run in `cron.job_run_details`, which never empties itself; Supabase recommends a clean-up job. It's best with no more than 8 jobs running at once, each under 10 minutes. Ours take milliseconds, because they only queue a web request.
- **`pg_net`** is asynchronous: it queues the request, and a background worker sends it after the transaction commits. It keeps GitHub's replies in `net._http_response` for 6 hours. Its default timeout is 2 seconds.
- **GitHub's start endpoint:** `POST /repos/febinthedev/visasponsorjobsuk/actions/workflows/{file}/dispatches`, with body `{"ref":"main"}`. Missing inputs take the workflow's defaults; discovery's defaults are `guess` and 330 minutes. GitHub replies 200 (with the run's ID) or 204. A fine-grained token needs the repository permission **Actions: Read and write**. Every workflow already has `workflow_dispatch`.
- **GitHub's API** wants a `User-Agent` header, plus `Accept: application/vnd.github+json` and `X-GitHub-Api-Version`.
- **Fine-grained tokens** can be given no expiry date. GitHub removes tokens unused for a year; this one is used every day.
- **Supabase's public API** (the Data API) exposes the `public` schema by default. Postgres lets everyone run a new function unless that's revoked.
- **Migrations:** the founder runs them, with `npm run db:migrate`, which connects as `postgres`. drizzle-kit writes a hand-written migration with `npm run db:generate -- --custom --name=<name>`; this is the project's first. New migrations go to the local test database first (README).
- **Concurrency groups:** each workflow already has its own, with `cancel-in-progress: false`. A run started while another is going waits for it. GitHub keeps one waiting run per group.
- **Collection has a hard 2-hour time limit** (`timeout-minutes: 120`).

## 5. How it works

**The timetable (UTC)**

| Workflow | File | Times | Change |
|---|---|---|---|
| Sponsor register sync | `register-sync.yml` | 05:00 | same |
| Job board discovery | `discovery.yml` | 23:00 | same |
| Job collection | `collect-jobs.yml` | 00:30, 06:30, 12:30, 18:30 | same |
| Sponsorship check | `sponsorship-check.yml` | 02:30, 08:30, 14:30, 20:30 | was hourly at :15 |
| Clean-up of the clock's log | (in the database) | daily, 03:45 | new |

**Why the check moves to four times a day (Founder, 2026-12-10: D1, as proposed):**
- **New ads only arrive with a collection.** Every check run so far either followed a collection (sending 14–1,125 ads) or did nothing. The 01:18 run on 12-09 sent nothing.
- **Answers come back fast.** Every batch was answered inside the same run (6–15 minutes), well within its 30-minute wait.
- **It rarely overlaps a collection.** It starts 2 hours after each collection, when collection's hard time limit has run out. The two overlap only if GitHub starts a collection late and that collection then uses its full 2 hours. That makes the label-write race seen on 12-08 unlikely. If it happens, each job's claim still stops double posts.
- **What it costs:** a new Sponsorship offered job reaches the channel about 2–2½ hours after its collection starts, instead of about 1–1½. Answers that take longer than the run's wait are picked up by the next check, 6 hours later. That hasn't happened yet.
- **What doesn't change:** each ad is checked once whatever the schedule, so AI cost is the same.
- **Unaffected:** NHS Jobs and Teaching Vacancies offers never go to the AI, and collection posts them itself, as now.

**The pieces, all in one hand-written migration**
1. Switch on `pg_cron` and `pg_net`, the way Supabase's docs say (`if not exists`).
2. **A schema `private`,** not exposed by the Data API. No access for `anon` or `authenticated`.
3. **A function `private.start_workflow(file text)`:**
   - reads the key from `vault.decrypted_secrets` by the name `github_actions_dispatch_token`;
   - if there's no key, it does nothing and raises a notice (this is the case on the local test database);
   - otherwise it queues one `net.http_post` to the endpoint in section 4, with `{"ref":"main"}`, the headers in section 4, and a 10-second timeout;
   - `execute` is revoked from `public`.
4. **Five cron jobs, each with a stable name:** `start-register-sync`, `start-discovery`, `start-collection`, `start-sponsorship-check` and `clean-cron-history`. Each start job only runs `select private.start_workflow('<file>')`. The clean-up keeps 7 days of `cron.job_run_details`.

**What the founder sees**
- **Runs start on time.** In the Actions tab they show as "workflow_dispatch" rather than "schedule".
- **Telegram reports arrive as now.** The check still reports only when something happened.
- **Supabase dashboard, Integrations → Cron:** the five jobs and each run's history.
- **GitHub's replies from the last 6 hours,** with this query in the SQL editor (the README gets a copy):
  ```sql
  select created, status_code, left(content::text, 200) as reply
  from net._http_response order by created desc limit 20;
  ```
  - 200 or 204 means started;
  - 401 means the key is wrong or revoked;
  - 404 means the key can't see the repository or workflow;
  - 422 means the workflow can't be started on request, or the branch name is wrong.

**When something breaks**
- **The key expires or is revoked:** GitHub answers 401, nothing starts, and the collection reports stop. The founder notices the missing reports; the to-do list's "hours since the last collection" query confirms it. Fix: a new key, pasted over the old one on the dashboard's Vault page (the README gives the steps).
- **GitHub Actions has an outage:** that start is lost, and the next scheduled run catches up, as today. The founder can always press **Run workflow**.
- **Supabase is down:** nothing starts, but the site's database is down then too.
- **Who can read the key:** anyone with the database password, through `vault.decrypted_secrets`. That's the founder and the `DATABASE_URL` GitHub secret: the same holders who can already change all the data. A leaked key can only start, cancel or re-run this repository's workflows, and the AI check's $15-a-month ceiling still applies.
- **A start comes while the previous run of the same workflow is still going:** it waits, as now (concurrency groups).

**Removing GitHub's own schedule**
- For the first 2 days, both clocks run. GitHub's late runs add a few extra runs, which are harmless: concurrency groups keep them in line, and each run only catches up.
- Then a commit removes the `schedule:` block from all four workflow files. It keeps `workflow_dispatch`, and updates each file's header comment to say Supabase starts it. **(Call)**
- To roll back: put the `schedule:` blocks back, and unschedule the five jobs with `cron.unschedule('<name>')`.

## 6. What the founder does

1. Read and approve this design. D1–D3 are decided.
2. **Create the GitHub key** (fine-grained personal access token): GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token.
   - Repository access: only `visasponsorjobsuk`.
   - Permissions: **Actions: Read and write** (Metadata: Read is added automatically).
   - Expiry: **No expiration** (D2).
3. **Store it in Vault** on the Supabase dashboard's Vault page ("Add new secret"), without sharing it with anyone. Name: `github_actions_dispatch_token`. Use the Vault page, not the SQL editor: the editor keeps saved snippets, which would hold the key in plain text. **(Call, 2026-12-11)** The README gives the steps.
4. Commit and push the build, then run `npm run db:migrate`, preferably at a time when no collection is running.
5. Watch the next day's Telegram reports. After 2 good days, push the commit that removes GitHub's schedule.

**Decisions (the founder chose each proposal on 2026-12-10)**
- **D1, check frequency:** 4 times a day, 2 hours after each collection. **(Founder)** The alternative was to keep it hourly.
- **D2, key expiry:**
  - no expiry date **(Founder)**: it can never stop the runs by surprise, and it can only start workflows in this one repository;
  - not chosen: 1 year with a dated reminder. That follows GitHub's general advice, but a forgotten renewal would stop everything without warning.
- **D3, an alarm when GitHub refuses a start:**
  - not now **(Founder)**: missing Telegram reports show it within hours;
  - not chosen: build one now. A second database job would message the founder on Telegram when GitHub answers with an error, which would need the bot token and chat ID in Vault as well.

## 7. Testing and acceptance

**Tests (on the local test database, inside transactions that are always rolled back, so nothing is ever sent):**
- With a test key stored inside the transaction, `private.start_workflow('collect-jobs.yml')` queues exactly one request:
  - to the right address;
  - with body `{"ref":"main"}`;
  - with the bearer header and the GitHub headers.
- Without a key, it queues nothing.
- The five cron jobs exist with the timetable in section 5, and each start job calls the right file.
- `anon` and `authenticated` can't run the function, and can't see the schema.
- The migration runs cleanly on the local copy (`npm run db:local:migrate`) before the founder runs it live.

**Acceptance on live:**
- For 2 days, every timetable entry has a "workflow_dispatch" run in the Actions run list that started within 5 minutes of its time. Claude checks this with `gh run list`.
- `net._http_response` is for diagnosing a missing run, since it only keeps 6 hours.
- Then the schedule-removal commit, and 1 more day of on-time runs.

## 8. Rollout

1. Build, test-first, on the local test database: the migration, the README section, and the updated docs:
   - the README's schedule;
   - the blueprint's mentions of the hourly check;
   - a note in the AI check design §9 that this design replaces the hourly schedule;
   - the to-do item from 2026-12-09.
2. The founder: key, Vault, push, migration (section 6).
3. Two days with both clocks.
4. Commit removing the `schedule:` blocks; the founder pushes.

## 9. Left to the builder

- Whether the migration also sets the clock (`cron.schedule`), or a separate step does. The proposal is the migration, so the local copy and live match.
- The exact way to switch on each extension on Supabase (schema and grants), following Supabase's current docs.
- Whether pg_cron and pg_net run on the local Supabase as on live. If the local clock fires, it does nothing without a key, so that's harmless.
- How the tests read `net.http_request_queue` and `cron.job`.
- The `User-Agent` text, which must name no person, for example `visasponsorjobsuk-scheduler`.
- The clean-up time and how long the trial lasts (proposed: 03:45 and 2 days).
- Wording changes in code comments that say "hourly", such as `run-report.ts`.

## 10. Later

- An alarm when GitHub refuses a start (D3), if missing reports turn out to be too slow a signal.
- A GitHub App instead of a personal key, if more people ever work on the project.
- Starting the check the moment a collection finishes (GitHub's `workflow_run` event), if 2 hours after the start turns out to be too fixed.
