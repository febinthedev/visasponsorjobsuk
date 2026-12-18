# To-do

## Cleanup for the two-label site (2026-12-02)

- [x] Four stages, listed in [cleanup-plan.md](cleanup-plan.md): two labels; remove the going-rate and title-coding machinery; other unused columns and starter files; documents. Done 2026-12-02.

## Before deployment

- [x] **Terms of Service page.** Create the page and point the "Terms of Service" link in `src/components/login-form.tsx` to it. The link currently goes to `#`. Done 2026-12-14: `/terms` (`docs/superpowers/specs/2026-12-13-terms-privacy-credits-design.md`).
- [x] **Data attribution.** Show the Open Government Licence attribution on the site, for example on the About or Terms page: "Contains public sector information licensed under the Open Government Licence v3.0. Source: Office for National Statistics; contains OS data © Crown copyright and database right 2024." This covers the UK place names in `src/lib/uk/data/gb-places.json` and the Home Office register of sponsors. Done 2026-12-14: the footer credits the register, NHS Jobs, Teaching Vacancies and the place names in this wording (same design).
- [x] **Privacy Policy page.** Create the page and point the "Privacy Policy" link in `src/components/login-form.tsx` to it. The link currently goes to `#`. A privacy policy is required under UK GDPR, because premium profiles hold personal data. Done 2026-12-14: `/privacy`, describing what the site keeps at launch; it's updated when premium arrives (same design).

## Labeller fixes from the Sponsorship offered audit (2026-12-01)

Checked all 212 live Sponsorship offered jobs: 193 right, 17 wrong, 2 unclear. Each fix gets a test built from the ads' own sentences, then all 212 jobs are checked again so only the intended labels change.

- [x] **Refusals written after the word "sponsor" (12 jobs).** Read "visa sponsorship is not available" (Affirm, New Relic, FloQast), "will not be provided" (Systemiq), "not currently hiring individuals… who now or in the future require sponsorship" (Lincoln International) and "not currently in a position to help candidates… if they require visa sponsorship" (HelmGuard) as refusals. Count "an existing right to work in the UK" as a requirement. Monzo's "We can sponsor visas for the UK (not Spain)" must stay an offer.
- [x] **Job duties are not offers (5 jobs).** A sentence about doing sponsorship work is not an offer: "coordinate visa and sponsorship processes" (algo1), "Familiarity with UK HR compliance and visa sponsorship" (Level Zero Health), "visa sponsorship administration" (Lupa Pets), "Own work permit, visa and sponsorship casework" (Neko Health), "Own visa sponsorship, renewals" (Rogo).
- [x] **Decide: "should discuss this with the hiring manager" (Neudata, 2 jobs).** Decided (founder 2026-12-01): it says nothing about sponsorship, so the job is Open to all.
- [x] **Don't quote a question.** When choosing the sentence to quote, skip questions such as "Can you sponsor visas?" (Tracebit).
- [x] **Delete the wrong posts from the Telegram channel.** No longer needed: the founder deleted the old channel on 2026-12-02 and started a new one, where every post has its message ID stored.
- [x] **Remove channel posts automatically.** When a posted job closes or loses its Sponsorship offered label, delete its post using the stored message ID. Check first whether Telegram's 48-hour limit on deleting messages applies to a bot that is an admin of the channel.
  - **Done for lost labels (2026-12-08):** the Sponsorship check withdraws the post of a job that loses Sponsorship offered (`src/lib/telegram/withdraw.ts`). A post under 48 hours old is deleted; an older one is edited to a short notice.
  - **Done for closed jobs (2026-12-18):** each Sponsorship check also takes down the posts of jobs that closed, in the same way, 3.5 seconds apart and within the run's posting deadline. The old post is edited to "Job closed". The run report counts them in one line, and a run whose only news is these sends no report.
  - **The 48-hour limit applies to admins too.** Tested 2026-12-18: Telegram refused to delete a 16-day-old post ("message can't be deleted"), although the bot is a channel admin with the right to delete messages.

## Labeller fixes from the Likely eligible and new entrant audit (2026-12-01)

Checked all 132 live jobs (112 Likely eligible, 20 new entrants): 124 right, 1 wrong, 7 unclear. 10 of the 124 have a wrong occupation code that doesn't change the label.

- [x] **Deal sizes are not pay (1 job).** BlueOptima's Enterprise Sales Director was read as paying £100k to £200k from "selling £100k to £200k ARR deals". The ad gives no salary, so it should be Open to all.
- [x] **Commission and bonus are not salary (4 jobs).** The Home Office counts guaranteed basic pay only. "OTE £106,000 - £127,500" (Grafana Labs), "£65-80K OTE" (Zen Educate) and "£100K - £130K total compensation (base salary + bonus)" (Galatea, 2 jobs) give no basic pay. Proposed: a figure given only as OTE or total compensation doesn't count as salary.
- [x] **Jobs with no ad text (2 live jobs).** Zen Educate's CRM Marketing Manager and Retention & Growth Marketing Manager on Lever have no text, so they can only be Open to all. Find out why the Lever reader got none. No longer needed (2026-12-13): both jobs have closed, and only 1 of 23,481 live jobs has no text (on SmartRecruiters).
- [x] **Must stay as it is: Omnea's legal note (4 jobs).** "Where roles have hard-specified requirements (e.g. [X] days in office, unable to provide visas, etc)…" is a general note, not a refusal. Add it as a test with the refusal fix.

## Findings from the Open to all audit (2026-12-01)

Read the 426 Open to all ads that mention sponsorship, visas or work permits but weren't read as an offer or a refusal, and a sample of 50 "job not eligible" jobs.

- [x] **Missed offers (2 jobs).** Offers worded without "sponsor": "ControlAI can provide visa assistance for exceptional candidates we hire into the UK, but not the US" and "Neo4j can provide visa support for exceptional international applications". Both employers are A-rated, so both should be Sponsorship offered. Three more turned up while building the check set: University of the West of England's "We are able to sponsor qualifying candidates for this role under the Home Office Skilled Worker visa route" was hidden by a sentence about bringing right-to-work documents to the interview.
- [x] **Refusals not read (about 165 jobs).** None changes a label today, because these jobs are already Open to all for other reasons. They would start to matter once more titles are matched (4b). The wordings: "You must have a UK work permit" and "UK, US or EU work permit" (Private Equity Insights, FirstMind); "have a work permit (if applicable)" (Indie Campers); "sponsorship is not available" (Lead Forensics); "We cannot sponsor this role" (Ekimetrics); "only able to accept applications from those based in the UK or who have sponsorship to live and work in the UK" (Jamf, 2 jobs); "unable to accept applications from candidates on dependent VISA's, Student Tier-4 VISA's, Tier-2 Skilled worker VISA's…" (Frasers Group).
- [x] **Must stay ignored.** Add these as tests with the sponsorship fixes:
  - "unable to sponsor or obtain export licenses" (Cirrus Logic, 32 jobs);
  - "For US based roles only… support future H-1B sponsorship" (Roblox);
  - Visa the card scheme;
  - executive, event and clinical-trial sponsors;
  - company-sponsored benefits.
- [x] **One-word title matches hide eligible jobs (4b).** When the full title isn't in the index, the matcher falls back to its last word and accepts any code. Examples:
  - "Financial Resource Management Specialist" (Jane Street), "Software Quality Operations Specialist" (Waymo) and "EWRA Specialist" (Binance) → business sales executives;
  - "Content & Communications Strategist" (PhysicsX) → business associate professionals;
  - "Store Manager" (Frasers Group) → betting shop managers;
  - "Configuration Manager" (SCALIAN) → IT technicians;
  - "Senior Legal Operations Executive" (Binance) → travel agents.

  7 of the 50 sampled may be eligible jobs wrongly marked not eligible, which scales to roughly 250 of the 1,871. Done 2026-12-01: a single word counts only if it names one job (a short list in `occupation.ts`); "Manager, Software Engineering" is read as "software engineering manager". Title matching was removed with Likely eligible on 2026-12-02.
- [x] **Placeholder ads not caught.** The "Test Job…" ads ("Test Job C", "Test Job VAsu1") on SmartRecruiters boards are left out by title since 2026-12-03.

## Scheduled runs (2026-12-09)

- [x] **Watch GitHub's schedule; build an outside scheduler only if needed.** Needed: on 2026-12-10 collections fell to one a day. Done 2026-12-15: Supabase's scheduler starts the workflows (`docs/superpowers/plans/2026-12-11-supabase-scheduler.md`). Every run started on time from 12-12 to 12-15, so GitHub's own schedule was removed.
  - **What's happening:** since 6 December GitHub has run only one or two of the four daily collections, and the hourly Sponsorship check about twice a day. Nothing changed on our side: GitHub delays, and sometimes drops, scheduled runs when it's busy.
  - **What it costs:** nothing is stuck, because each run picks up everything the missed runs would have done. New jobs appear, and filled jobs disappear, up to about a day late, instead of within about 6 hours.
  - **When to act:** build a scheduler outside GitHub that starts the workflows through GitHub's API if any of these happens:
    - collections drop below about one a day;
    - jobs pile up waiting for the AI check;
    - fresher jobs become worth the setup.
  - **How to check:** the queries below are read-only; run them in Supabase's SQL editor.
    1. **Collections:** each one sends a "✅ Job collection succeeded" message on Telegram. A whole day without one is the signal. Collections per day for the last week:
       ```sql
       select finished_at::date as day, count(*) as collections
       from runs
       where kind = 'jobs' and status = 'succeeded' and finished_at > now() - interval '7 days'
       group by 1 order by 1;
       ```
    2. **Jobs waiting for the AI check:** they show as Open to all until checked. The signal is the oldest waiting more than about 24 hours, or the count growing over several days. Also watch for "still waiting" above 0, or "⚠️ Per-run cap reached", in the Sponsorship check reports.
       ```sql
       select count(*) as waiting,
         round(extract(epoch from now() - min(labelled_at)) / 3600) as oldest_hours
       from jobs
       where closed_at is null and label_reason = 'awaiting_check';
       ```
    3. **Freshness:** this one is your call. Each collection report's "N closed" counts jobs the employers had already removed while the site still listed them. If those numbers grow, or users mention dead links, fresher jobs are worth it. Hours since the last collection:
       ```sql
       select round(extract(epoch from now() - max(finished_at)) / 3600, 1) as hours_since_last_collection
       from runs
       where kind = 'jobs' and status = 'succeeded';
       ```
