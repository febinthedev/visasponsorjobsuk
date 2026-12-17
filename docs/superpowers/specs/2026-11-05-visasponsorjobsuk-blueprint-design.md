# VisaSponsorJobsUK — Product Blueprint

Date: 2026-11-05
Updated: 2026-12-02, for two labels: Sponsorship offered and Open to all
Status: in use, updated as decisions are made

Labels used in this document:
- **(Founder)**: decided by the founder.
- **(Call)**: Claude's call, which the founder can override.
- **(Builder)**: left to whoever builds it.

---

## 1. Intent: why this exists

LinkedIn, Indeed and other job boards are full of recruitment-agency posts, reposts and low-quality "bullshit" listings. Applying through those boards is also inefficient. **(Founder)**

VisaSponsorJobsUK lists only **genuine jobs that UK employers publish on their own careers sites**. It shows the **key facts** of each job (title, employer, place, salary, job type, hours and what the ad says about sponsorship; not the full description, Founder 2026-12-03) and sends the applicant **straight to the employer's own application page**. Every employer on the site holds a UK Home Office sponsor licence. **(Founder)**

The main product answers one question for people who need a visa: **"Does this job offer visa sponsorship?"** **(Founder, 2026-12-01)**

It used to be "Will this job sponsor me, or could it?" The "could it" half, the Likely eligible labels, was dropped: people would blame the site when a "likely" job didn't sponsor. The effort goes into finding more sponsors' careers pages instead. **(Founder, 2026-12-01)**

## 2. Who it serves

| Audience | Who | What they need |
|---|---|---|
| **Primary** | Experienced workers switching from one sponsored job to another. Graduates moving off the Student or Graduate visa. | Jobs that state sponsorship. |
| **Secondary** | Anyone with the right to work in the UK. | Genuine, employer-posted jobs with no agency noise. |

**(Founder)**

## 3. Goals, non-goals, anti-goals

**Goals**
- List as many genuine UK jobs from licensed sponsors as possible, to attract traffic. **(Founder)**
- Label every job by sponsorship status (§5). **(Founder)**
- Offer a paid personalised job page plus Telegram alerts (§7). **(Founder)**
- Bring new people to the Telegram channel and the site with Instagram posts, made from the site's own jobs on an admin-only page and posted by hand. **(Founder, 2026-12-15; design: `docs/superpowers/specs/2026-12-15-instagram-posts-design.md`)**
- **Success at 3 months:** good traffic and 100–200 paying users. **(Founder)**

**Non-goals for v1**
- Jobs outside the UK. All jobs must be UK-based. **(Founder)**
- CV upload or CV parsing. **(Call)**
- Discount codes, free trials, refunds through the site (handled manually in Stripe), employer or team accounts. **(Call)**
- Recurring subscriptions. **(Founder)**

**Anti-goals: these would defeat the product even if it works**
- Agency or third-party jobs appearing anywhere on the site. **(Call, from the founder's core promise)**
- Non-UK jobs appearing on the site. **(Founder)**
- A job labelled "Sponsorship offered" when it isn't. A false green is worse than a missed one. **(Call)**
- Hand-curating employers or jobs. Collection must be automated. The founder is solo. **(Founder, earlier session)**

## 4. Working rules for this project

These are the founder's rules. **(Founder)**
- Nothing is built without the founder's explicit go-ahead. No extra features or work beyond what was asked.
- Every implementation is test-driven: write a failing test first, then make it pass.
- No work is called done without fresh verification evidence.
- Follow the Karpathy guidelines: simplest working code, surgical changes, assumptions stated out loud.
- **Code first, minimal AI.** Ads are read with rules and keyword checks in code. AI is used only where code genuinely can't cope, and each such use is raised with the founder first.
  - First approved use (founder, 2026-12-07): the sponsorship check, `docs/superpowers/specs/2026-12-08-ai-sponsorship-check-design.md`.

## 5. Job labels: the core of the product

Each job gets one of two labels, checked in this order. **(Founder, with calls marked; two labels since 2026-12-01)**

1. **Excluded: not listed at all.** Any of these applies:
   - the job is outside the UK;
   - the employer is a recruitment or staffing agency;
   - the ad is missing a title or a working apply link.

   **(Call, from the founder's rules)**
2. **Sponsorship offered.** The ad explicitly says the employer will sponsor a visa, for example "visa sponsorship available" or "we can sponsor a Skilled Worker visa". This label applies **even if the salary isn't stated**. **(Founder)**
3. **"No sponsorship" overrides an offer.** If the ad says "no sponsorship", "must already have the right to work in the UK" or similar, the job can only be **Open to all**. **(Founder approved)**
4. **Open to all.** Every other job from a licensed, non-agency employer.

**Edge cases (Call)**
- **Sponsorship offered requires the employer's Worker licence to be A-rated** (`sponsors.rating = 'a'`; Premium and SME+ count as A). B-rated employers (downgraded for compliance problems, so they generally can't sponsor new workers), provisional UK Expansion Worker licences, and employers with only a Temporary Worker licence get **Open to all**. **(Founder approved, 2026-11-16)**
- A job listed in several locations is kept if at least one is in the UK, and only the UK locations are shown.
- "Remote – UK" counts as UK. A bare "Remote" with no country is treated as unclear and isn't listed.

**Dropped (Founder, 2026-12-01).** Two more labels, **Likely eligible** and **Likely eligible for new entrants**, were worked out from the job title's occupation code (SOC 2020), the Home Office salary thresholds and going rates, and the job type. They were dropped for the reason in §1. The going-rate tables, the occupation codes and the title matching were removed with them on 2026-12-02 (`docs/cleanup-plan.md`); git history keeps them.

**Reading the ad (Builder, within these constraints)**
- Salary: work out the annual pay from the ad's stated salary, converting hourly, daily or monthly figures to a yearly amount. Both ends of a range are stored; the salary filter uses the **lower end**. **(Call)**
- **Job type** is stored as a list, because a job can have more than one type, for example `{full_time, fixed_term}`. The allowed types are: `full_time`, `part_time`, `fixed_term` (fixed-term or temporary), `zero_hours`, `freelance` (freelance, consultant or contractor) and `early_careers` (apprenticeships, internships, graduate schemes). An empty list means the ad didn't say. It's shown on the job page; `early_careers` is meant to be a filter too. **(Founder)**
- Every label must be reproducible from the stored ad text, the labeller version, and the stored AI answer for that text and check version. Store which rule fired, and the matching phrase if there is one, so the founder can check any label. **(Call)**

**Labeller as built (2026-11-28, `src/lib/label/`, runs after every collection).** **(Call, unless marked)**
- Unpaid volunteer roles, and ads with no title or apply link, are never stored. **(Founder)**
- Sponsorship: only sentences about visas count ("event sponsors" don't). A refusal ("we do not sponsor visas") or a requirement to already have the right to work ("you must have the right to work in the UK") anywhere in the ad means Open to all; "not for every role" caveats next to an offer don't count as a refusal.
  - **Refusals are read wherever the negation sits (Founder, 2026-12-01).** This covers "visa sponsorship is not available" and "not currently hiring individuals… who now or in the future require sponsorship". A requirement to already hold a UK work permit or working visa also counts ("Have a UK work permit"), as does an existing right to work ("Having an existing right to work in the UK"). The routine right-to-work check every employer makes ("you will be asked to produce your right to work documents") is not a refusal.
  - **Offers include visa help worded without "sponsor"** ("can provide visa support for exceptional international applications"). Some sentences are never offers: the duties of a People team ("Own visa sponsorship, renewals", "visa sponsorship administration", "experience supporting UK visa processes"), "should discuss this with the hiring manager", and pointers to "further information". A question ("Can you sponsor visas?") is quoted only when the ad has no other offer sentence.
  - **Audit check set.** Every ad read in the 2026-12-01 audits (1,675 ads) is kept in `src/lib/label/sponsorship.checkset.json`, as its sponsorship sentences and the answer a person gave. A test fails if the reader gives a different answer for any of them.
- Salary: only figures that read as pay. Referral bonuses, allowances, budgets, funding, OTE and "total first-year compensation" are skipped. Only guaranteed basic pay counts (Founder, 2026-12-01): the last pay word before a figure decides ("the OTE (On-Target Earnings) compensation range for this role is £106,000" is skipped; in "OTE £80,000, base salary £50,000" the base counts). So do "£65-80K OTE" and "£100K - £130K total compensation" on the same line, and deal sizes ("selling £100k to £200k ARR deals"). Hourly pay × stated weekly hours (37.5 if not stated) × 52; daily × 260; monthly × 12. "Up to £X" has no lower end.
- **Salary the hiring system lists (Founder, 2026-11-30):** Ashby and Lever can hold pay apart from the ad. It is stored as `listed_salary` and read before the ad text. Only pounds; £0 placeholders and "per year" figures under £1,000 are ignored. Greenhouse is skipped (its pay field is almost never filled for UK jobs and has no pay period).
- Job type is read from the title, and from the ad text only when stated outright ("This is a part-time role"), because ad text is full of company boilerplate. Internships count as temporary contracts. Stated hours under 30 a week count as part-time.
- Placeholder ads ("General Application", "Talent Pool", "Expression of Interest", test posts) are never stored. **(Founder, 2026-11-29)**
- **Jobs listed in the UK but really based abroad are not stored (Founder, 2026-11-30).** Found with Anduril's "Flight Test Engineer UAE", listed as London. The ad's job-specific phrases ("you will be based in…", "this role is based in…", "right to work in…") decide: if they name only places abroad, the job is dropped. A move abroad as part of the job also counts, in the ad or the title ("willingness to relocate to Abu Dhabi", "(relocation to Auckland, New Zealand)"), unless the same sentence offers a UK place. We only list jobs actually based in the UK: a job based abroad that only "considers" London is dropped too (Founder, 2026-11-30). The hiring system's office (Greenhouse "offices") counts only with a second sign from the title or ad, because some employers list just their head office.
- **An offer of a foreign visa isn't UK sponsorship (Founder, 2026-11-30):** "a UAE residence visa sponsored by…", "H-1B", "green card".
- **Exact duplicates are shown once (Founder, 2026-11-30):** the same title, description and UK places posted more than once on a board. One role recruited in several towns stays as separate jobs, each with its own apply link.
- **One ad reposted under many titles is shown once (Founder, 2026-11-30: "do what is best").** Private Equity Insights posted one description 495 times under different titles. When 4 or more ads on a board share the same full description and places, only the lowest ID is kept. Titles naming different places or shops ("Barista | Marble Arch"), or language versions after " | ", stay apart; ads under 300 characters never count. Up to 3 genuinely different roles sharing a description are kept.
- **The home page shows only Sponsorship offered jobs (Founder, 2026-11-30);** Open to all is one click away in the label key.
- **People can filter by where a job is advertised:** NHS Jobs, Teaching Vacancies (added 2026-12-06), or employers' careers pages. **(Founder, 2026-12-04)**
- **Category comes from title words only (2026-12-02).** It used to fall back on the occupation code. Each word list has tests, including titles that must not move ("Legal Cashier" stays Business).
- **AI sponsorship check (Founder, 2026-12-07 and 2026-12-08; design: `docs/superpowers/specs/2026-12-08-ai-sponsorship-check-design.md`).** Four times a day, 2 hours after each collection starts (`npm run check`, the "Sponsorship check" workflow; Founder, 2026-12-10), Claude reads the ads the rules can't settle: careers-page ads at A-rated employers that mention visas and that the rules don't read as a refusal. Haiku reads first; ads the rules read as offers, and any Haiku answer other than a confident "not offered", go to Sonnet. Refusals found by the rules are final. A job gets Sponsorship offered only when Sonnet says so, with a quote that is checked against the ad; until the answer arrives it is Open to all, shown as still being checked. NHS Jobs and Teaching Vacancies keep their own rules. Answers are stored per ad text and `CHECK_VERSION` (`src/lib/label/ai-check.ts`).
- **Labeller version.** `LABELLER_VERSION` in `src/lib/label/label-job.ts` is stored with each label (`jobs.rules_version`). Change it whenever what the labeller produces changes: the next collection then relabels every live job.

## 6. Job collection

**Employers (Founder approved)**
- Download the Home Office register of licensed sponsors automatically every day.
- Exclude agencies automatically, using name keywords and (Builder) any other free signal such as Companies House SIC codes.

**Sources, easiest first (Founder)**
- **Phase 1:** employers whose careers pages run on a hiring system with public, structured job feeds: Greenhouse, Lever, Ashby, Workable.
- **SmartRecruiters** is read from employers' public careers pages. Its API isn't used: that robots.txt bars readers like ours. Employers on SmartRecruiters' do-not-crawl list are skipped. **(Founder, 2026-12-03: use every source we can)**
- **Recruitee and Teamtailor (Founder, 2026-12-05):** read from each employer's public careers-site feed (Recruitee's offers API, Teamtailor's jobs RSS). Their terms, read 2026-12-05, bind only the employer, whose content the ads are. A Recruitee site whose employer has switched its public feed off ("Public API disabled") is treated as having no jobs, never read another way (2026-12-06). Recruitee discovery runs at 2 checks a second, because it failed at 6.
- **Teaching Vacancies (Founder, 2026-12-06):** read from the Department for Education's public jobs feed. Each school, trust or college on it counts as one board. Each new ad's page is read once, for key facts only, never the school's contact details. Those facts include the school's own answer on visas: "Skilled Worker visas can be sponsored" is an offer, and "Visas cannot be sponsored" is a refusal. Its terms (read 2026-12-06) allow reuse under the Open Government Licence v3.0, credited wherever its ads appear. They also set two conditions: never charge a fee or commission for contacting, interviewing or hiring someone who answers an ad, and never charge users to click through to Teaching Vacancies. **So school jobs stay free and are never part of any paid feature.** School and academy names (not trusts) match only when the register's town fits too, because many schools share a name. A school's link to its academy trust or council isn't built yet. That link would come from the government's school register (GIAS), whose bulk download is a form at an address its robots.txt closes to automated readers, so it waits on the founder.
- **Not possible without permission (checked 2026-12-03):** Workday and Trac (both block automated readers), and LinkedIn (its terms ban automated copying). **Checked 2026-12-05:** BambooHR (its terms ban robots copying content from its service) and Pinpoint (its careers sites block all readers). Personio, Gem and Rippling are unresolved: their terms couldn't be read or are unclear.
- **NHS Jobs** is read through its public vacancy feed. Its jobs go on the website and the Telegram channel. **(Founder, 2026-12-04)** Its employer terms (10.2 and 10.3, updated 2 September 2026) allow reuse under the Open Government Licence, with a link back. Its older candidate terms still ban commercial use, so ask NHSBSA to confirm before the jobs earn money.
- **NHS Jobs labels:** an employer's own clear yes is Sponsorship offered; so is NHS Jobs' standard notice welcoming applicants who need sponsorship, when the employer adds nothing about it. A no, unclear wording, and Agenda for Change Bands 2 to 4 are Open to all. **(Founder, 2026-12-03; the notice confirmed 2026-12-04)**
- **If a source complains, its jobs are taken down. (Founder, 2026-12-03)**
- **Check a source's terms before reading anything from it.** The site must not create legal problems. **(Founder, 2026-12-03)**
- **Later:** other hiring systems, one at a time.

**Finding each employer's hiring system (Builder):** do it automatically, never by hand. Board names come from public web archives (Common Crawl, read from the crawl's index files since 2026-12-05; names that fit an employer are checked first) and from names guessed from the register name, tried on each system's public feed. Each name tried is recorded in `discovery_checks` (a table the founder approved), so it isn't asked for twice.

**The matching rule (Founder, 2026-11-16).** A board belongs to an employer only if all of these hold:
1. The board's company name, normalised the same way as register names, is the start of exactly one live employer's normalised name, in whole words: "monzo" matches "monzo bank", but "wise" doesn't match "wiseman".
2. The board has at least one UK job.
3. That employer isn't an agency.

If two or more employers could match, the board is stored as `ambiguous` and skipped, never guessed. An exact name doesn't beat longer names that start with it: the register has "WISE", a different organisation from "Wise Payments". **(Call)**

**Later, with separate approval (Founder):** search the web for the careers pages of employers still unmatched, starting with A-rated Skilled Worker employers, and detect the hiring system behind each page. The search service and its budget are decided first. Truly custom careers sites come after that, one at a time, and only for large employers.

**Known gaps:** employers whose brand is unrelated to their legal name (Roofoods → Deliveroo) aren't found until the web search. Agencies with neutral names aren't caught by the name rule.

**Industries:** no industry filter at the start. Take every UK job we can read. Sort each job into a category: Healthcare, Software & IT, Engineering, Finance, Business, Marketing, Sales, Design, Education, Other. The builder may refine this list. **(Founder; Call: exact list)**

**Data kept per job:**
- title, employer, UK location(s), salary as written plus the worked-out annual figure;
- hours, contract type, the full description (used for labelling, never published), the apply URL on the employer's site;
- posting date, first seen, last seen, category, label, label reason, labeller version.

**(Founder approved)**

**Freshness**
- Collect jobs every 6 hours **(Call)**.
- A job disappears from the site once it's no longer on the employer's feed.
- Ads posted more than 3 months ago are hidden: not on the site and not posted to the channel. They stay in the database, so changing the limit needs no new collection. **(Founder, 2026-12-03)**
- Jobs are stored before they're labelled, and unlabelled jobs are hidden everywhere until they are. **(Founder approved)**
- Closed jobs are deleted 7 days after they close. **(Founder, 2026-11-16)**
- As built (2026-11-17): an edited ad loses its label and is relabelled in the same run. A board that fails to read is marked `error` and its jobs stay open; a board that no longer exists is marked `not_found` and its jobs close; both are tried again next run. Jobs of employers that leave the register or become agencies close at the start of each run, and a closed job that reappears reopens.
- Remove duplicates across sources.

**UK-only check:** be strict and handle place names that exist both in the UK and abroad (Melbourne, Perth, Cambridge MA, London ON). Use the feed's country field where there is one. When the location is unclear, don't list the job. **(Call)**

**Be polite to employer sites (Call):** respect robots.txt, keep request rates low, and identify the scraper with a generic user agent.

## 7. Free vs premium

**Free: no account needed (Founder approved)**
- Browse every listed job, with labels and key facts.
- Search, and filter by category, label, location and salary.
- Apply links go straight to the employer.

**Premium: one-off passes through Stripe, no auto-renewal (Founder)**

| Pass | Price |
|---|---|
| Week | £3.99 |
| Month | £9.99 |
| Lifetime | £49.99 |

- Sign in with Supabase Auth, using Google or an email magic link. **(Call)**
- **Profile form:** highest education level and subject, total years of experience, job titles held or wanted (chosen from suggestions), one or more categories, and current visa situation. **(Founder: education and experience; Call: field breakdown)**
- **Personal page:** a separate premium section with only matched jobs, newest first. Location and salary are **filters only**, not matching factors. **(Founder: filters; Call: ordering)**
  - **It shows only Sponsorship offered jobs, with a checkbox to also show jobs that don't offer sponsorship (Open to all).** **(Founder, 2026-12-02)** With the box ticked, Sponsorship offered jobs still come first. **(Call)**
- **Matching (code, no AI):** a job matches when all of these hold:
  - its category is one of the user's categories;
  - its title matches one of their job titles;
  - its seniority fits their years of experience. Check in this order:
    1. stated years ("X years' experience") are compared directly with the user's years;
    2. otherwise, seniority words in the title (graduate, junior, senior, lead) are used;
    3. if there's neither, seniority isn't used for matching.

    For display and filters, a job that only states years gets a level from these bands: 0–1 junior, 2–4 mid, 5–7 senior, 8+ lead. `graduate` comes only from words in the ad. **(Founder)**

  **(Founder: education and experience including level; Call: the mechanics)**
- **"Asks for" line (Founder, 2026-11-30):** labels judge the job, not the candidate, so channel posts and job pages also show what the employer asks for: the years of experience the labeller read, and common certificates (ACA/ACCA/CIMA as one accountancy qualification, CIPD, PRINCE2, PMP, CFA, NEBOSH, IOSH, CSCS, and Food Safety / HACCP with a level). Certificates the ad calls optional are left out. Degrees are not shown yet: ads mention them in founder bios and "nice to haves", so the reading was wrong too often. Not part of the label.
- **Telegram channel (Founder, 2026-11-30, before going live):** after each collection, new Sponsorship offered jobs are posted to a public channel as they arrive (every waiting job since 2026-12-05, one every 3.5 s, until 110 minutes after the run started), linking to the employer's own apply page. Each post's message ID is stored. The same bot sends the founder a report after every GitHub Actions run (the sponsorship check reports only when something happened or went wrong).
  - **Jobs that lose Sponsorship offered after they were posted (Founder, 2026-12-08):** the sponsorship check deletes a post under 48 hours old and edits an older one to a short notice. A post that no longer exists (deleted by hand) is recorded as already gone. Posts it can't change are listed in its report for the founder.
  - **Restarted 2026-12-02 (Founder):** the old channel, which also had Likely eligible posts, was deleted and a new one started. The 200 live Sponsorship offered jobs were posted at once with `npm run channel:post`, so new visitors have something to see.
- **Telegram alerts:**
  - The user links their account once, through a bot deep link.
  - When a new matched job is labelled Sponsorship offered, send a message with the title, employer, location, salary, label and link. Open to all jobs never trigger alerts. **(Founder)**
- **Expiry (Call, founder approved):**
  - Send a Telegram reminder one day before a pass expires.
  - At expiry the personal page and alerts stop, but the profile is kept.
  - Buying a pass while one is active adds the time to the end.
  - Lifetime never expires.

## 8. How it's built

**Current repo**
- Next.js 16.4.5 with the App Router, with `cacheComponents`, `partialPrefetching` and the React Compiler switched on.
- React 19.3, TypeScript.
- Tailwind v4, and shadcn (`base-nova` style, Base UI) with lucide icons.
- Supabase (Postgres and Auth via `@supabase/ssr`).
- Drizzle ORM 1.0 RC with drizzle-kit and postgres-js.
- Environment keys: listed in `README.md`.

**Next.js 16 warning:** this version differs from older Next.js. Read `node_modules/next/dist/docs/` before writing Next code (see AGENTS.md).

**Hosting (Founder)**
- **Vercel** hosts the website and anything that must answer instantly: the Stripe webhook and Telegram account linking.
- **GitHub Actions** runs all scheduled work:
  - daily register download and hiring-system discovery;
  - job collection, labelling, expiry and alerts every 6 hours;
  - the AI sponsorship check four times a day, 2 hours after each collection;
  - daily pass-expiry reminders.
- **Supabase's scheduler starts each workflow** at its time, through GitHub's "run workflow" request, because GitHub's own schedule dropped most runs from 2026-12-06. **(Founder, 2026-12-11; design: `docs/superpowers/specs/2026-12-10-supabase-scheduler-design.md`)**
- Both sides use one Supabase database.

**Testing:** Vitest. **(Call)** It's needed for the test-driven rule.

**Migrations:** the founder runs database migrations themselves.

**Known risks for the builder to watch and report on**
- **GitHub Actions minutes.** A private repo gets 2,000 free minutes a month. The repo is public (checked 2026-12-02), so this matters only if it goes private. Measure real run times early and report before this becomes a cost.
- **Scheduled runs start late.** GitHub's scheduler started runs 30–75 minutes late until 2026-12-05, then dropped most of them. Supabase's scheduler now starts them (Hosting above). If it fails, the Telegram run reports stop: the README says how to check.
- **Employers' ad text.** Publish key facts and at most a short quote about sponsorship. Always credit the employer and link to the original ad.
- **UK GDPR.** Premium profiles hold personal data, so the site needs a privacy policy and a way to delete an account.

## 9. Suggested build order (each step needs the founder's go-ahead)

1. **Foundation:** Vitest and the database schema.
2. **Sponsor register:** daily download and storage, with agencies excluded.
3. **First source:** Greenhouse discovery and collection, with the UK-only check.
4. **Labeller:** the label rules in code, tested against a hand-checked sample of real ads.
5. **Public site:** job list, filters, job detail page with key facts and apply link.
6. **More Phase 1 sources:** Lever, Ashby, Workable.
7. **Premium:** auth, profile form, Stripe passes, personal page, matching.
8. **Telegram:** account linking, alerts, expiry reminders.
9. **More sources:** other hiring systems whose terms allow it.

**(Call)** Step 5 gives the site something to show early, which supports the traffic goal.

## 10. Left to the builder

- Database schema details and indexes.
- Page layouts and visual design, within the shadcn setup.
- The exact keyword lists for sponsorship statements, "no sponsorship" statements, agency detection and seniority. Each list must be covered by tests.
- How each hiring system is discovered and read.
- The URL structure and SEO details. **(Call)** Suggestion: add Google for Jobs structured data on job pages, which supports the traffic goal. The founder must approve it before it's built.
