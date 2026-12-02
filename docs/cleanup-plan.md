# Cleanup plan (2026-12-02)

The site moves to two labels, **Sponsorship offered** and **Open to all** (founder, 2026-12-01). This list covers everything that becomes unused, and everything that was already unused. It comes from a read of every file, the schema, all 6 migrations and the live database on 2026-12-02.

## How each stage is done, so nothing breaks

1. Run the full test suite first, so any later failure is known to be new.
2. Change the tests first, then the code (TDD).
3. Before committing: full test suite, type check, lint and build all pass. The type check catches anything still using a removed part.
4. **Code goes out before the database changes.** Removing a table or column only happens after the code that used it is pushed. In the other order, the 6-hourly collection run would fail.
5. You run each migration (`npm run db:migrate`) when the stage says so.
6. Old migration files are never edited or deleted. Each change is a new migration.

Nothing removed is user data. The going rates and ONS job titles can be downloaded from gov.uk again if they're ever needed.

## What was checked

- **Database:** 422 MB in all. 12 tables, plus drizzle's own migrations table. The live columns match `src/db/schema.ts` exactly. 6 migrations, all applied, and `drizzle-kit check` passes.
  - Rows: `discovery_checks` 1,109,432; `sponsors` 128,336; `occupation_titles` 29,215; `jobs` 9,737 (7,529 live); `job_sources` 750; `occupations` 412; `runs` 101; `profiles` 1; `rule_sets` 1; `passes`, `saved_jobs` and `alerts_sent` 0.
  - Live jobs: 7,196 Open to all, 202 Sponsorship offered, 112 Likely eligible, 19 new entrants.
  - Channel: 375 posts so far. 207 are Sponsorship offered, 119 Likely eligible, 20 new entrants and 29 Open to all (relabelled since posting). Only the last 20 have a stored message ID.
- **Code:** every exported function and constant was checked for use outside its own file. All 17 UI components and all packages are in use. The exceptions are listed below.

## Keep (checked: in use or planned)

- **Collection:** the 6 hiring-system readers, the UK/abroad/repost rules, the place-name list and `scripts/build-uk-places.ts` (how that list is rebuilt). The Workable reader has 0 boards today: only the `archive` discovery source looks for Workable boards.
- **Register and discovery:** `sponsors`, `job_sources` and `discovery_checks`. `county` and `agency_reason` are stored but not shown; they come from the register and explain the agency flags.
- **Labeller parts that stay:** the sponsorship reader and its check set, salary, job type, hours, contract length, years of experience, seniority (blueprint §7 uses it for premium matching), "Asks for", and the category (title words).
- **Site, sign-in, Telegram** (channel posts and run reports).
- **Premium (still planned, founder 2026-12-02):** the `passes`, `saved_jobs` and `alerts_sent` tables; the profile fields for education, experience, job titles, categories and visa situation; the Telegram link fields; the `alerts` and `reminders` run kinds.
- **Phase 2 systems** in the allowed list: `workday`, `nhs_jobs`, `trac`.
- **`requireAdmin` and the `/admin` access rule:** unused until admin pages exist, and small.
- **`src/lib/utils.ts`:** nothing imports it, but shadcn's config (`components.json`) points to it, and adding a component may need it. It's one line.
- **`.agents/`, `.claude/skills/`, `skills-lock.json`:** the Supabase agent skills, not part of the app.
- **`rls_auto_enable` (a database function):** Supabase's own; it turns on row-level security for new tables. It isn't from our migrations.

## Stage 1: two labels

The labeller, site and channel switch to two labels. The table structure doesn't change yet.

**Code**
- [x] `src/lib/label/decide.ts`: keep the first three rules (refusal → Open to all; employer not A-rated → Open to all; offer → Sponsorship offered). Anything else is Open to all with a new reason such as `no_offer`. Remove the Likely eligible rules: Skilled Worker route, occupation, going rate, full time, contract length, salary thresholds, and the 37.5-hour week.
- [x] `src/lib/label/label-job.ts`: pass the decision only what it still needs. The occupation match stays until stage 2, for the category and `soc_code`.
- [x] `src/db/schema.ts`: `LABELS` becomes `sponsorship_offered`, `open_to_all`. Update the label column comments and the channel comment.
- [x] `src/lib/jobs/labels.ts`: remove the two Likely eligible entries from `LABEL_INFO`, `NEW_ENTRANT_HELP`, and the explanations that use going rates and thresholds (`meets_threshold`, `meets_new_entrant_threshold`, `no_skilled_worker_route`, `occupation_*`, `no_going_rate`, `not_full_time`, `contract_too_short`, `no_salary`, `salary_below_threshold`). Add the explanation for the new reason.
- [x] `src/app/jobs/[id]/page.tsx`: remove the new-entrant help, the occupation and threshold inputs, and the £41,700 / £33,400 fallbacks. Reword the "A guide, not immigration advice" note: labels no longer use the Home Office rules.
- [x] `src/lib/jobs/queries.ts`: remove the joins to `occupations` and `rule_sets`, and the fields they fill: `occupation_title`, `going_rate`, `new_entrant_going_rate`, the two thresholds, and the unused `labelled_at`.
- [x] `src/components/jobs/job-label.tsx`, `src/components/ui/badge.tsx`, `src/app/globals.css`: remove the `eligible` and `entrant` variants, icons and colours.
- [x] `src/components/jobs/label-key.tsx`: two boxes instead of four.
- [x] `src/app/page.tsx`: the intro still says "and which meet the Skilled Worker rules"; reword it.
- [x] `src/lib/telegram/job-post.ts`: post Sponsorship offered only. Remove the 🔵 and 🟣 marks and the non-offer explanation.
- [x] `src/lib/telegram/channel.ts`, `src/lib/telegram/run-report.ts`, `scripts/collect.ts`: update the label lists and the comments.
- [x] Tests: update `decide`, `label-job`, `labels`, `filters`, `job-post`, `run-report`, `channel.db` and `queries.db`.

**Data, in this order**
1. You push the code.
2. `npm run label -- --apply --all` relabels every live job. Expected: about 202 Sponsorship offered; all the rest Open to all.
3. You run the migration, which narrows the label check to the two labels. It fails if any job still has an old label, so it must come after step 2.
4. The channel (founder 2026-12-02: delete it and start again):
   1. You delete the old channel.
   2. I clear the "posted" marks on every job. This comes before the new channel ID is set: until then, a collection run's posts fail, so nothing gets marked and nothing is posted twice.
   3. You create the new channel and add the bot as an admin that can post.
   4. You put its ID in `TELEGRAM_CHANNEL_ID`, in `.env.local` and in the GitHub secret.
   5. `npm run channel:post` posts the live Sponsorship offered jobs, one every 3.5 s, each with its message ID.

Done 2026-12-02:
- 7,526 live jobs relabelled: 200 Sponsorship offered, 7,326 Open to all. 11 closed jobs still had old labels, which would have failed the migration; the same labeller gave them Open to all.
- Migration applied.
- New channel: 200 posts, each with its message ID, none posted twice.

## Stage 2: remove the going-rate and title-coding machinery

**Code**
- [x] Delete `src/lib/rules/` (`gov-uk`, `ons`, `store`, `xlsx` and their 4 test files) and `scripts/rules-import.ts`. Remove the `rules:import` script from `package.json`.
- [x] Delete `src/lib/label/occupation.ts` and its tests (title tidying, the modern-title table, the one-word list, `roleFirst`).
- [x] `src/lib/label/store.ts`: no more loading of rule sets or the occupation index. `rules_version` keeps its name, but stores a version number set in the labeller's code. Changing that number makes the next collection relabel every job, so `--all` is no longer needed after each labeller change.
- [x] `src/lib/label/category.ts`: categories from title words only (drop the occupation-code fallback). Measured on 2026-12-02: without the fallback, 198 of 7,529 live jobs (2 of the 202 Sponsorship offered) would move to Other (1,946 → 2,144). Add title words for the common ones first ("architect", "DBA", "product owner", "general practitioner", "support specialist", "relationship manager", "delivery manager", "bid manager"), each with a test, then measure again.
  Done 2026-12-02:
  - added words for architects, product owners, delivery managers, DBAs, information security, desktop and systems support; sonographers, dietitians, GPs and paediatricians; underwriters, paraplanners and credit managers; new business and bid managers, retail and shop assistants; community and campaign managers; naval architects, machinists, steelworkers and production planners;
  - "relationship manager" was left out: in these ads it's sometimes lending, sometimes sales;
  - "retail", "cashier" and "technical support" were tried and narrowed: they moved "Legal Cashier", "Senior Product Manager (Retail Media)" and hardware support engineers to the wrong category;
  - measured on the 7,526 live jobs: Other goes from 1,953 to 2,058; no label or salary changes. Most of the jobs moving to Other had a wrong code ("Shift Leader" as healthcare, "Research Associate, Library" as engineering).
- [x] `scripts/label.ts`: no rule set to report.
- [x] `package.json`: remove `fflate` (only the rules import used it).
- [x] `src/components/site-footer.tsx`: credit only what's still used: the sponsor register and the ONS place names, no longer the Immigration Rules or the ONS occupation classification.
- [x] `src/db/schema.ts`: remove `rule_sets`, `occupations`, `occupation_titles` and `jobs.soc_code` (its index and its link to `occupations`).
- [x] Tests: update `label-job`, `category`, `label/store.db`, `queries.db`, `schema`.

**Data, in this order**
1. You push the code.
2. `npm run label -- --apply` straight away, so the next collection run doesn't have to relabel 7,500 jobs. The version number changed, so every job is due.
3. You run the migration (`drizzle/20261202213808_gorgeous_wilson_fisk`). Checked: it drops the two links to `occupations`, then `occupation_titles`, `occupations` and `rule_sets`, then the `soc_code` index and column. Run it only after the push, and not while a collection run is going (they start at 00:30, 06:30, 12:30 and 18:30 UTC): the old code reads `rule_sets`.

Done 2026-12-02: all 7,526 live jobs relabelled with the new version (labels unchanged: 200 Sponsorship offered, 7,326 Open to all); migration applied, 9 tables left.

## Stage 3: other unused columns and starter files

These were unused before the label change.

- [x] `profiles.birth_month` and its check: only for "under 26" new entrants. Never filled, and no code uses it. `visa_status` stays for premium.
- [x] `sponsors.company_number`, `company_number_status`, `company_checked_at`, their index and check, `COMPANY_NUMBER_STATUSES`, and the `companies_house` run kind. A Companies House lookup was never built: all 128,336 rows are empty. Founder 2026-12-02: remove.
- [x] `jobs.hours_per_week`: written but never read. The hours still convert hourly pay to yearly while labelling, and `hours_text` is still shown. Its 614 values are all worked out from `hours_text`, so nothing is lost. The labeller's output is otherwise unchanged, so its version stays and no relabel is needed.
- [x] `README.md`: the create-next-app starter text. Replace it with a short one: what the project is, the npm commands, and the environment keys it needs.
- [x] `public/file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg`: starter images; nothing uses them.
- [x] `src/index.ts`: an empty file from the first commit.
- [x] Tests: `schema` (birth month, company number, weekly hours, run kinds), `label-job`.

**Data:** you push, then run the migration (`drizzle/20261202215725_cute_avengers`). Checked: it drops the birth month and company number checks, the company number index, then `jobs.hours_per_week`, `profiles.birth_month` and the three Companies House columns, and removes `companies_house` from the run kinds (runs only hold discovery, jobs and register). Run it only after the push, and not while a collection run is going: the old code writes `hours_per_week`.

Done 2026-12-02: migration applied (9 migrations); the five columns are gone.

## Stage 4: documents

- [x] **Blueprint:** rewrite for two labels.
  - §5: remove rules 4 and 5 and the data sources (Table 1 and 3, going rates, ONS index), and keep the sponsorship rules.
  - §7: matching ("label fits their visa situation", "New entrants only"), alerts ("either Likely eligible label") and the channel.
  - §8: "Environment keys already set" still lists Anthropic.
  - §9 step 1: "rules-data tables".
- [x] **To-do list:**
  - remove what no longer applies: the whole "Title matching still to decide (4b)" section, which also repeats five items, and "Wrong occupation codes";
  - reword "Jobs with no ad text": the Lever reader getting no text is still worth checking;
  - keep the placeholder ad;
  - update the channel items.
- [x] `docs/superpowers/plans/2026-11-16-job-sources-plan.md`: the finished plan for step 3, still marked "draft for founder review". Check that its founder decisions are in the blueprint, then delete it (git history keeps it).
- [x] **You, in `.env.local` and Vercel** (I don't touch secrets): `ANTHROPIC_API_KEY` and `PASSWORD` aren't used by any code. Remove them if nothing else needs them. Done: the founder removed both from `.env.local` (2026-12-02). `NEXT_PUBLIC_SITE_URL` and `NEXT_PUBLIC_CONTACT_EMAIL` aren't used yet either, but the Terms and Privacy pages will likely need them.

Done 2026-12-02:
- Blueprint: two labels in §1–3, §5, §7 and §9. The old labels are kept as a short "Dropped" note with the reason. Rule numbers 1 and 3 and step 4 are unchanged, since code comments cite them. Taken in from the step 3 plan: the board matching rule, the later web search, deleting closed jobs after 7 days, and hiding unlabelled jobs. The repo is public, so the Actions minutes limit doesn't apply.
- Premium page (founder 2026-12-02, answering the question this stage raised): a separate premium section shows only Sponsorship offered jobs, with a checkbox to also show Open to all jobs. The label is no longer matched against the user's visa situation (blueprint §7).
- To-do list: rechecked on 2026-12-02. There are 25 live jobs with no ad text (not 2) and 10 "Test Job…" ads (not 1), mostly on HR-software companies' SmartRecruiters boards. Both items are updated; nothing is fixed yet.

## Decisions (founder 2026-12-02)

1. **The channel:** delete the whole channel and start a new one with Sponsorship offered jobs only (steps in stage 1).
2. **Companies House columns:** remove (stage 3).
3. **Database size:** the project moves to Supabase Pro soon, so the size below isn't a concern.

## Not cleanup, but you should know

**Database size: 422 MB.** Supabase's free plan allows 500 MB. The project moves to Pro soon (founder 2026-12-02).
- `discovery_checks` is the largest table: 175 MB, almost all of it 1.1 million "no board here" checks. They are kept so discovery doesn't ask again for 90 days.
- `jobs` is 168 MB and `sponsors` 63 MB.
- Stage 2 frees only about 5 MB.

Storing the "no board" checks more compactly, or keeping fewer of them, would be the real fix. That's a separate decision.
