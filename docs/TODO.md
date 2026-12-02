# To-do

## Cleanup for the two-label site (2026-12-02)

- [ ] Four stages, listed in [cleanup-plan.md](cleanup-plan.md): two labels; remove the going-rate and title-coding machinery; other unused columns and starter files; documents.

## Before deployment

- [ ] **Terms of Service page.** Create the page and point the "Terms of Service" link in `src/components/login-form.tsx` to it. The link currently goes to `#`.
- [ ] **Data attribution.** Show the Open Government Licence attribution on the site, for example on the About or Terms page: "Contains public sector information licensed under the Open Government Licence v3.0. Source: Office for National Statistics; contains OS data © Crown copyright and database right 2024." This covers the UK place names in `src/lib/uk/data/gb-places.json` and the Home Office register of sponsors.
- [ ] **Privacy Policy page.** Create the page and point the "Privacy Policy" link in `src/components/login-form.tsx` to it. The link currently goes to `#`. A privacy policy is required under UK GDPR, because premium profiles hold personal data.

## Labeller fixes from the Sponsorship offered audit (2026-12-01)

Checked all 212 live Sponsorship offered jobs: 193 right, 17 wrong, 2 unclear. Each fix gets a test built from the ads' own sentences, then all 212 jobs are checked again so only the intended labels change.

- [x] **Refusals written after the word "sponsor" (12 jobs).** Read "visa sponsorship is not available" (Affirm, New Relic, FloQast), "will not be provided" (Systemiq), "not currently hiring individuals… who now or in the future require sponsorship" (Lincoln International) and "not currently in a position to help candidates… if they require visa sponsorship" (HelmGuard) as refusals. Count "an existing right to work in the UK" as a requirement. Monzo's "We can sponsor visas for the UK (not Spain)" must stay an offer.
- [x] **Job duties are not offers (5 jobs).** A sentence about doing sponsorship work is not an offer: "coordinate visa and sponsorship processes" (algo1), "Familiarity with UK HR compliance and visa sponsorship" (Level Zero Health), "visa sponsorship administration" (Lupa Pets), "Own work permit, visa and sponsorship casework" (Neko Health), "Own visa sponsorship, renewals" (Rogo).
- [x] **Decide: "should discuss this with the hiring manager" (Neudata, 2 jobs).** Decided (founder 2026-12-01): it says nothing about sponsorship, so the job is Open to all.
- [x] **Don't quote a question.** When choosing the sentence to quote, skip questions such as "Can you sponsor visas?" (Tracebit).
- [ ] **Delete the wrong posts from the Telegram channel.** Updated 2026-12-01 after steps 2–4 were applied: 41 posts in all, 29 whose label changed and 12 whose job has closed. By hand, since they were posted before message IDs were stored: Affirm, New Relic, FloQast, Systemiq, Lincoln International, HelmGuard, algo1, Level Zero Health, Lupa Pets, Neko Health, Rogo and Neudata (19 posts).
- [ ] **Remove channel posts automatically.** When a posted job closes or loses its visa label, delete its post using the stored message ID.

## Labeller fixes from the Likely eligible and new entrant audit (2026-12-01)

Checked all 132 live jobs (112 Likely eligible, 20 new entrants): 124 right, 1 wrong, 7 unclear. 10 of the 124 have a wrong occupation code that doesn't change the label.

- [x] **Deal sizes are not pay (1 job).** BlueOptima's Enterprise Sales Director was read as paying £100k to £200k from "selling £100k to £200k ARR deals". The ad gives no salary, so it should be Open to all.
- [x] **Commission and bonus are not salary (4 jobs).** The Home Office counts guaranteed basic pay only. "OTE £106,000 - £127,500" (Grafana Labs), "£65-80K OTE" (Zen Educate) and "£100K - £130K total compensation (base salary + bonus)" (Galatea, 2 jobs) give no basic pay. Proposed: a figure given only as OTE or total compensation doesn't count as salary.
- [ ] **Jobs with no ad text (2 jobs).** Zen Educate's CRM Marketing Manager and Retention & Growth Marketing Manager have empty descriptions, so they were labelled from the title and listed salary alone. Find out why the Lever reader got no text, and decide whether a job with no ad text can get a visa label.
- [ ] **Wrong occupation codes (11 jobs), to fix with better title matching (4b).** "Partner" → solicitors (Outset, Waymo ×2, Autotrader's Data Protection Business Partner); "product engineer" → production engineers (Attio ×2, Risk Ledger); "operations engineer" → mechanical engineers (Risk Ledger's Security Operations Engineer); "validation manager" → IT managers (Monzo ×2); "learning manager" → education managers (Duolingo). Labels are right today because the salaries clear every rate, except possibly Autotrader's.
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

  7 of the 50 sampled may be eligible jobs wrongly marked not eligible, which scales to roughly 250 of the 1,871. Done 2026-12-01: a single word counts only if it names one job (a short list in `occupation.ts`); "Manager, Software Engineering" is read as "software engineering manager".
- [ ] **Placeholder ad not caught.** "Test Job C" (Cezanne HR) is live. Add it to the placeholder rule.

## Title matching still to decide (4b, 2026-12-01)

312 live jobs have a qualifying salary and are held back only by their title. Most need a founder decision on which occupation code a title family gets. The families with the most jobs:

Researched 2026-12-01 against the ONS coding index and the Home Office going rates:

- [ ] **Product manager** (about 17 jobs). ONS gives six codes (IT, R&D and sales managers, financial and production directors, and retail sales supervisor) and codes "product owner" as IT managers only. Proposed: IT managers (2132, £55,000; new entrant £38,500).
- [ ] **"X Lead" read as "X manager", "Head of X" as "X manager", "VP/Director of X" as "X director"**, then the usual index lookup. 15 jobs find a code, about 12 of them as Likely eligible (marketing leads ×5, implementation, client delivery, compliance, business development, bid, internal audit).
- [ ] **Key, strategic, enterprise, territory and partner account managers** (about 5). ONS codes key and national account managers as sales accounts and business development managers only. Proposed: 3556 (£55,200).
- [ ] **Researchers in a science or tech field** (about 4: quantum, machine learning). ONS gives science and engineering codes, plus HR officers and market research interviewers. Proposed: leave out the last two (except "market", "user" and "UX" researchers), so the strictest science rate applies (£58,700).
- [ ] **Product designer** (5). ONS codes it as a non-eligible design code (3429) meant for physical products; UX and UI designers are web design professionals (2141, £43,800). Proposed: 2141 when the ad is about digital design (mentions UX, UI or Figma).
- [ ] **Account executive** (about 18). ONS codes "enterprise account executive" as business sales executives (3552), which isn't eligible. Proposed: not eligible, as ONS has it.
- [ ] **Associate** (36) and **engineering manager** (5): kept unclear (founder 2026-11-29). ONS mixes solicitor, finance and warehouse work for the first, and IT, factory and garage for the second.
- [ ] **Account manager** (8): key, strategic, enterprise, territory and partner account managers.
- [ ] **"… Lead", "Head of …", "VP …", "Director of …"** (about 40 not found): "Data Science Lead", "Head of Data", "VP, Sales EMEA".
- [ ] **Product designer** (5): digital product design at software firms. The index gives a manufacturing design code.
- [ ] **Researcher** (6): quantum and machine-learning researchers.
- [ ] **Check:** "Director, Engineering, AI Search" (Algolia) is coded 1121, production managers in manufacturing, because that's how the ONS index codes "engineering director". The salary clears any plausible rate.
