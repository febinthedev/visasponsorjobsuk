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
| `DIRECT_DATABASE_URL` | Migrations and the database tests (session pooler, port 5432) |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase sign-in |
| `ANTHROPIC_API_KEY` | The AI sponsorship check (scripts and the hourly workflow) |
| `TELEGRAM_BOT_TOKEN` | The bot that posts to the channel and sends run reports |
| `TELEGRAM_CHANNEL_ID` | The public jobs channel |
| `TELEGRAM_CHAT_ID` | The founder's chat, for run reports |

The GitHub workflows need `DATABASE_URL`, `ANTHROPIC_API_KEY` and the three Telegram keys as repository secrets.

## Commands

| Command | What it does |
| --- | --- |
| `npm test` | Run every test (the database tests run inside transactions that are rolled back) |
| `npm run lint`, `npm run build` | Lint; production build |
| `npm run db:generate` | Write a migration from changes to `src/db/schema.ts` |
| `npm run db:migrate` | Apply migrations |
| `npm run db:studio` | Browse the database |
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

- 23:00: discovery (`.github/workflows/discovery.yml`)
- 05:00: register sync (`register-sync.yml`)
- 00:30, 06:30, 12:30, 18:30: job collection (`collect-jobs.yml`)
- every hour at :15: AI sponsorship check (`sponsorship-check.yml`)

Don't run `npm run db:migrate` while a collection is running: a run started on older code may write to a column the migration removes.
