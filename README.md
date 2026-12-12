# VisaSponsorJobsUK

UK jobs from employers on the Home Office register of licensed sponsors, read from the employers' own careers boards. Each job gets one of two labels:

- **Sponsorship offered**: the ad says the employer can sponsor a visa.
- **Open to all**: everything else.

The site publishes key facts only, never the full ad, and links to the employer's own page.

New Sponsorship offered jobs are also posted to the Telegram channel.

The full design is in `docs/superpowers/specs/2026-11-05-visasponsorjobsuk-blueprint-design.md`; open work is in `docs/TODO.md`.

## Stack

Next.js (App Router), Drizzle ORM on Supabase Postgres, Vitest, GitHub Actions for the scheduled jobs.

## Setup

```bash
npm install
npm run db:migrate   # bring the database up to date
npm run dev          # http://localhost:3000
```

`.env.local` needs:

| Key | Used for |
| --- | --- |
| `DATABASE_URL` | The app and scripts (Supabase transaction pooler, port 6543) |
| `DIRECT_DATABASE_URL` | Migrations (session pooler, port 5432) |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase sign-in |
| `ANTHROPIC_API_KEY` | The AI sponsorship check (scripts and the Sponsorship check workflow) |
| `TELEGRAM_BOT_TOKEN` | The bot that posts to the channel and sends run reports |
| `TELEGRAM_CHANNEL_ID` | The public jobs channel |
| `TELEGRAM_CHAT_ID` | The founder's chat, for run reports |

The GitHub workflows need `DATABASE_URL`, `ANTHROPIC_API_KEY` and the three Telegram keys as repository secrets. The tests don't read `.env.local`.

### The local test database

The tests run against a local copy of Supabase on this machine, never the live database: they refuse to start if a database address points anywhere else (`src/test/local-database.ts`).

1. Install and start Docker Desktop (free for businesses under 250 staff and under $10M revenue).
2. Install the Supabase command-line tool: `brew install supabase/tap/supabase` (set up with 3.5.0). Never run `supabase link`: the local copy stays unconnected to the live project.
3. `supabase start`, then `npm run db:local:migrate` to build the tables. The copy uses about 700 MB of memory.
4. `npm test`.
5. `supabase stop` when done. The data survives a stop; `npm run db:local:reset` empties the copy and rebuilds its tables.

Supabase Studio at http://127.0.0.1:54323 shows the local copy. If the copy isn't running, `npm test` says how to start it and the database tests fail; they are never skipped.

The live site connects through Supabase's transaction pooler; the tests connect directly. The local pooler, tried on 2026-12-09, reproduced neither live pooler problem that `src/db/index.ts` guards against (prepared statements, and the 2026-11-30 stall), so the tests no longer re-check them. Keep `prepare: false` and `max_pipeline: 1`.

## Commands

| Command | What it does |
| --- | --- |
| `npm test` | Run every test against the local Supabase; it refuses any other database |
| `npm run lint`, `npm run build` | Lint; production build |
| `npm run db:generate` | Write a migration from changes to `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations to the live database |
| `npm run db:local:migrate` | Apply migrations to the local copy |
| `npm run db:local:reset` | Empty the local copy and rebuild its tables |
| `npm run db:studio` | Browse the live database (Supabase Studio at http://127.0.0.1:54323 shows the local copy) |
| `npm run register:sync` | Sync the sponsor register into `sponsors` |
| `npm run discover` | Find employers' boards on Greenhouse, Lever, Ashby, SmartRecruiters and Workable |
| `npm run collect` | Read every matched board, add, update and close jobs, label them, post to the channel |
| `npm run label` | Label jobs (new, edited, or labelled by an older labeller version) |
| `npm run check` | AI sponsorship check: send ads to Claude in batches, relabel the answered jobs, withdraw channel posts of jobs that lost Sponsorship offered, post new ones |
| `npm run check:eval` | Run the AI check over the hand-checked set and list wrong answers (always calls the API: about $0.50 a run) |
| `npm run channel:post` | Post every job waiting for the channel |
| `npm run notify` | Send the founder a Telegram report at the end of a workflow |

The scripts are dry runs unless given `-- --apply`. Each script's options are listed at the top of its file in `scripts/`.

## Schedule (UTC)

Supabase's scheduler (Supabase Cron) starts each workflow at its time, because GitHub's own schedule drops most runs (design: `docs/superpowers/specs/2026-12-10-supabase-scheduler-design.md`). During the 2-day trial GitHub's own schedule still runs too, so a few extra runs are expected. The **Run workflow** button in the Actions tab always works.

- 23:00: discovery (`.github/workflows/discovery.yml`)
- 05:00: register sync (`register-sync.yml`)
- 00:30, 06:30, 12:30, 18:30: job collection (`collect-jobs.yml`)
- 02:30, 08:30, 14:30, 20:30: AI sponsorship check (`sponsorship-check.yml`), 2 hours after each collection starts

Runs started by Supabase show as "workflow_dispatch" in the Actions tab.

Don't run `npm run db:migrate` while a collection is running: a run started on older code may write to a column the migration removes.

A new migration goes to the local copy first: `npm run db:generate`, then `npm run db:local:migrate` and `npm test`, then `npm run db:migrate` on the live database.

### The scheduler's key

Supabase starts the workflows with a GitHub key kept in Supabase Vault. Never paste it anywhere else: not in a chat, a file, or the SQL editor (the SQL editor keeps saved snippets, which would hold the key in plain text).

**To create it:** GitHub → Settings → Developer settings → Fine-grained tokens → Generate new token.
- Repository access: only `visasponsorjobsuk`.
- Permissions: **Actions: Read and write** (Metadata: Read is added by itself).
- Expiration: **No expiration**.

**To store it, or replace it:** the Supabase dashboard's **Vault** page (type "Vault" in the dashboard's search). Add a new secret named `github_actions_dispatch_token` with the key as its value. To replace it, edit that secret and paste the new key over the old one.

**To see the timetable and each run's history:** the dashboard's **Integrations → Cron**.

**GitHub's replies from the last 6 hours,** in the SQL editor:
```sql
select created, status_code, left(content::text, 200) as reply
from net._http_response order by created desc limit 20;
```
- 200 or 204: started;
- 401: the key is wrong, expired or revoked;
- 404: the key can't see the repository or the workflow;
- 422: the workflow can't be started on request, or the branch name is wrong.

**If the reports stop:** check the replies above, then the "hours since the last collection" query in `docs/TODO.md`.

**To roll back to GitHub's own schedule:** put the `schedule:` blocks back in the four workflow files, then in the SQL editor run `select cron.unschedule('<name>');` for each of `start-register-sync`, `start-discovery`, `start-collection`, `start-sponsorship-check` and `clean-cron-history`.
