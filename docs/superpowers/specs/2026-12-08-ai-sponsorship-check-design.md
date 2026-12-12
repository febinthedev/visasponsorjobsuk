# AI sponsorship check: design

Date: 2026-12-08
Status: draft, waiting for the founder's approval
Builds on: `2026-11-05-visasponsorjobsuk-blueprint-design.md` (the blueprint), §4 and §5

Labels used in this document:
- **(Founder)**: the founder decided it.
- **(Call)**: Claude's call. The founder can overrule it.

## 1. Why

The labeller reads ads with word rules (`src/lib/label/sponsorship.ts`). On 2026-12-07 the founder found two jobs wrongly labelled **Sponsorship offered**: DRW's "Immigration Specialist" and Hudson River Trading's "Senior Immigration Specialist". A search then found three more: Consumer Edge, Lyra and HR Wallingford. All five had been posted to the Telegram channel.

The cause is structural. The rules treat any sentence with "sponsor" and "visa" in it as an offer unless it matches a list of exceptions. HR and immigration jobs describe the *work* of sponsoring ("manage the sponsor licence", "experience with UK visa sponsorship") in endless wordings. Every fix adds another exception, and the next ad finds a new wording. A wrong Sponsorship offered label is the product's worst failure (blueprint §3: "A false green is worse than a missed one").

The founder said: "I don't want to keep finding them myself." The founder also wants offers the rules miss to be found. **(Founder, 2026-12-07)**

This is the blueprint's "AI only where code genuinely can't cope, raised with the founder first" case. The founder approved it on 2026-12-07.

## 2. The change in one paragraph

The rules keep deciding refusals and anything from an employer without an A-rated licence. For every other ad that mentions visas, an AI model reads the whole ad and answers *offered*, *not offered* or *unclear*. It also quotes the sentence its answer rests on. **Sponsorship offered** is given only when Claude Sonnet 5.5 says *offered* and its quote is really in the ad. Until that answer arrives, the job shows as **Open to all** and isn't posted. Requests go through Anthropic's Message Batches API (half price), with the long instructions cached. Each answer is stored against the exact text that was read, so a label can always be traced back.

## 3. Goals, non-goals, anti-goals

**Goals**
- No job is labelled Sponsorship offered because the ad describes sponsorship work, asks for sponsorship experience, or uses "sponsor" in another sense. **(Founder)**
- Offers the rules miss are found. **(Founder, 2026-12-07: "Both, find missed offers too.")**
- No one has to read ads by hand to keep labels right. **(Founder)**
- It costs a few dollars a month. **(Founder accepted the estimates in §10)**

**Non-goals**
- NHS Jobs and Teaching Vacancies. Their labels come from their own visa field or notice and stay as they are. **(Founder)**
- Using AI for anything else: salary, category, location, job type.
- Sending ads the rules read as refusals, or ads with no visa words, to the AI. **(Founder, 2026-12-08; evidence in §13)**
- Instant answers. A new offer may wait an hour or two before it turns green. **(Founder accepted batching on 2026-12-07)**
- A screen for reviewing AI answers by hand.
- Premium Telegram alerts. They aren't built yet. When they are, they follow the final label like everything else.

**Anti-goals: these would defeat the change even if it works**
- A job shown or posted as Sponsorship offered when Sonnet didn't say *offered*, or when its quote isn't in the ad.
- An AI outage, a missing key or an empty balance that turns any job green, or that stops job collection.
- A surprise bill.
- The founder having to read AI answers to keep labels right.

## 4. Constraints

- **Working rules (blueprint §4):**
  - Build only after the founder approves this document.
  - Test-driven: a failing test comes first.
  - Fresh evidence before anything is called done.
  - Karpathy guidelines.
  - The founder runs migrations (`npm run db:migrate`) and handles every secret.
- **No real API calls in `npm test`.** The Anthropic client is passed in, so tests use a fake.
- **Never print or log the API key.** It is read only from `ANTHROPIC_API_KEY`: `.env.local` on the founder's machine, and a repository secret in GitHub Actions.
- **Only the employer's ad text goes to Anthropic:** the title plus the plain-text description. It never includes user data. Anthropic doesn't use API inputs for training by default. The site still publishes only key facts and the one sponsorship quote (blueprint §8).
- The SDK `@anthropic-ai/sdk` (1.18.0) is already in `package.json`, not yet committed.
- **Next.js 16 rule (AGENTS.md).** This work is scripts, a workflow and `src/lib`, including the job page wording in `src/lib/jobs/labels.ts`. If any Next.js code is touched, read `node_modules/next/dist/docs/` first.

## 5. Which ads the AI reads

The label is decided in this order. Steps 1–4 are what happens today. Step 5 is new.

| Step | When | Label | AI? |
|---|---|---|---|
| 1 | The job comes from NHS Jobs or Teaching Vacancies | Their existing rules, unchanged | No |
| 2 | The rules find a refusal anywhere in the ad | Open to all; the refusal is final | No **(Founder, 2026-12-08)** |
| 3 | The employer's licence isn't A-rated | Open to all | No **(Call: these can never be Sponsorship offered, so asking is wasted money)** |
| 4 | The ad has no visa words | Open to all (`no_offer`) | No **(Founder, 2026-12-08)** |
| 5 | Every other ad | Decided by the AI answer for this ad's text (§6, §7) | Yes |

**Visa words:** `sponsor`, `visa`, `work permit`, `right to work`, `immigration` or `skilled worker`, ignoring case. **(Call)**
- The test reads the title and the description.
- Each word must start a word, so "advisable" doesn't count but "visas" and "sponsorship" do.
- This is the 2026-12-08 test, narrowed to word starts. Ads with none of these words held no offers (§13).

**How many ads:** today step 5 covers at most about 1,100 live ads:
- about 260 the rules call offers;
- about 846 the rules find no answer in.

Step 3 removes a few more. After that, it covers only new and edited ads.

## 6. How an ad is checked

**Models.** Claude Haiku 5.5 (`claude-haiku-5-5`) gives the first reading. Claude Sonnet 5.5 (`claude-sonnet-5-5`) gives the second reading, which is the one that counts. **(Founder, 2026-12-07)**

**What each model returns.** Structured JSON, with the schema enforced by the API (Appendix A):
- `evidence`: the one sentence the answer rests on, copied exactly from the ad, or `""` when the ad says nothing about sponsoring the applicant;
- `decision`: `offered`, `not_offered` or `unclear`;
- `confidence`: 0–100.

**Quote check (in code).** A quote passes when it is empty, or when both of these hold. **(Founder asked for quotes; the check is a Call)**
- **It appears in the text that was sent.** Before comparing, both are normalised: curly quotes become straight, runs of whitespace become one space, case is ignored, and a leading bullet in the quote is dropped. Both trials used this part. No quote failed it.
- **It starts and ends at an edge.** It must begin at the start of the text, a line, a bullet or a sentence. It must end at the end of the text or a line, or with `.`, `!`, `?`, `:` or `)`. This stops a fragment such as "offer visa sponsorship" passing when it was cut from "We don't offer visa sponsorship". On the 289 real quotes from the 2026-12-08 check, 287 passed. The two that failed were parts of refusal sentences.

**Who reads what**
- **Ads the rules call offers go straight to Sonnet.** **(Call)** The founder's plan had Haiku read first. Haiku said *offered* on nearly all of them in the trial, which sends them to Sonnet anyway. Going straight to Sonnet gives the same answer at about the same cost, and new offers turn green one batch sooner.
- **Every other ad in step 5 goes to Haiku first.** Sonnet then re-reads it when **any** of these is true:
  - Haiku said `offered` or `unclear`;
  - Haiku's confidence is below 80;
  - Haiku's quote fails the quote check;
  - Haiku's answer is missing or unusable. That covers an errored or expired request, a reply cut off by `max_tokens`, a refusal stop reason, or JSON that doesn't parse.

  **(Founder: offered, unclear and low confidence go to Sonnet. Call: the threshold of 80, bad quotes and errors.)**

**The final answer for an ad**

| Case | Final answer |
|---|---|
| Haiku answered and none of the conditions above sent the ad to Sonnet | `not_offered` |
| Sonnet says `offered`, with confidence 70 or more and a non-empty quote that passes the check | `offered` |
| Sonnet says `offered`, but its confidence is below 70 or its quote is empty or fails the check | `unclear` **(Call: the 70 floor follows the blueprint's "a false green is worse than a missed one")** |
| Sonnet says `not_offered` or `unclear` | That answer |
| Sonnet's reading fails | Tried again (see below) |

Only a final `offered` turns a job green.

**Failed readings and attempts** **(Call)**
- **These count as a failed attempt for one reading:**
  - an errored result;
  - a reply cut off by `max_tokens`;
  - a refusal stop reason;
  - JSON that doesn't parse.
- **These don't count:**
  - an expired request: it is simply sent again;
  - a batch that can't be created (no key, no balance, API down): the run fails and nothing was attempted.

  This way an outage or an empty balance never uses up attempts.
- **Haiku's reading** that fails goes straight to Sonnet (§6 above).
- **Sonnet's reading** is tried up to 3 times. After the third failure the final answer is `unclear`, with its own reason (for example `ai_failed`), and the run report lists it.

**Instructions.** The instructions and the 20 example sentences in Appendix A are the ones used in the 2026-12-08 check, plus one added after the evaluation run. They include the founder's ruling that "UK national or visa holder preferred, but not a dealbreaker" is not an offer **(Founder, 2026-12-08)**, and that "We welcome applications from candidates who require visa sponsorship." is one (Niantic; Sonnet had called it unclear) **(Founder, 2026-12-08)**. Both models get the same instructions.

## 7. Labels, the website and the channel

- **Waiting for an answer:** the job is **Open to all** with a reason such as `awaiting_check`. It isn't posted to the channel and doesn't count as an offer anywhere. **(Founder, 2026-12-07)**
- **Final `offered`:** **Sponsorship offered**, with Sonnet's quote stored as `label_evidence`. That quote is what the job page and the channel post show. The job is then posted like any other Sponsorship offered job.
- **Final `not_offered` or `unclear`:** **Open to all**. The quote stored as evidence is the one from the reading that decided the answer, and only if it passed the quote check. Otherwise no quote is stored. A quote that failed the check is never stored, so it can never be shown as the employer's words. **(Call)**
- **Reasons:** each outcome gets its own `label_reason`, so any label can be traced to the rule or answer behind it. The builder picks the names, for example `ai_offered`, `ai_not_offered`, `ai_unclear`, `ai_failed` and `awaiting_check`.
- **Job page wording** (`explainLabel` in `src/lib/jobs/labels.ts`). It currently falls back to "The ad doesn't say the employer can sponsor a visa" for any reason it doesn't know, which would be wrong for a confirmed offer. New reasons get these texts. The page doesn't mention AI, just as it doesn't mention rules today. **(Call)**
  - **Confirmed offer:** the existing offer text, "The ad says the employer can sponsor a visa.", with the quote.
  - **Not offered:** the existing "The ad doesn't say the employer can sponsor a visa.", with the quote if one was stored.
  - **Unclear or failed:** "The ad's wording on visa sponsorship isn't clear, so we don't list it as offering sponsorship."
  - **Waiting:** "We're still checking what this ad says about visa sponsorship."
- **An edited ad** has new text, so it gets a new check. Until that check finishes it shows Open to all. If it was already posted, it isn't posted again (`channel_posted_at` stays set).
- **`labelJob` stays pure.** It takes the stored final answer for the ad's text as one more input. Given the same ad, employer and answer, it always gives the same label.
- **Every caller passes the stored answer.** Both collection's `labelJobs` and the check run must pass it. If collection didn't, it would turn confirmed green jobs back to waiting.
- **One fingerprint function.** The request builder and the lookup must compute the fingerprint the same way, from the text actually sent.
- **`LABELLER_VERSION` changes** with this release, so the next run relabels every live job.

**Jobs that lose Sponsorship offered after they were posted.** These are the five known wrong jobs, plus any the first check rejects, and later any edited ad or licence downgrade. Nothing removes their channel posts today; that is an open item from 2026-12-01.
- **Telegram's limits** (Bot API page, read 2026-12-08):
  - a bot can delete a channel post only within 48 hours of sending it;
  - it can edit its own posts at any age.
- **What happens to the post (Founder, 2026-12-08):**
  - **Under 48 hours old:** the bot deletes it.
  - **Older, or if deleting fails:** the bot edits it to a short notice that keeps the job title and employer and says the job no longer lists visa sponsorship. The exact wording is the builder's. **(Call)**
  - **The post no longer exists** (Founder, 2026-12-08). The founder deleted four by hand on 2026-12-07, and they failed every hour. Now, when Telegram answers "message to delete not found" or "message to edit not found", the job is recorded as withdrawn and reported once as "post already gone". An edit Telegram calls "message is not modified" already shows the notice, so it counts as edited. Telegram has no stable error codes, so this matches its words. If Telegram rewords them, the post fails and is retried, as below.
  - **Editing fails, or no message ID** (posts from before 2026-12-01): the job is listed in the report for the founder. Failed edits are tried again in the next run. These include network errors, rate limits and a bot removed from the channel. **(Call)**
- **A job that later regains the label** isn't posted again, because `channel_posted_at` stays set. This is the same as today.
- **Either way, it happens once per job.** The change is caught as a change and recorded, so it isn't repeated every hour. It also goes in the run report, even when the run fails.

## 8. Storing answers

- **New table, one row per checked text** (working name `sponsorship_checks`). It holds:
  - a fingerprint (SHA-256) of the exact text sent;
  - the check version;
  - each reading's model, decision, confidence, quote and whether the quote passed;
  - the final answer;
  - the batch in flight, the number of attempts and the last error;
  - token counts, for cost reports.
  - It has a unique key on (fingerprint, check version) and Row Level Security switched on, like every other table.

  **(Call)**
- **Fingerprint of the text sent, not the job's `content_hash`.** **(Call)** The answer depends only on the text the model read. The same ad posted for several towns is then checked once. `content_hash` also covers the apply link and places, so it would check the same text again.
- **Check version** (a constant like `LABELLER_VERSION`, for example `CHECK_VERSION = "2026-12-08"`). It is stored with every row and changed whenever the instructions, examples, models, the thresholds (80 and 70) or the final-answer rules change. **(Call)**
  - A change means every ad in step 5 is checked again: about $1.60 at today's numbers.
  - Only answers from the current check version count. Until the new answers arrive, the affected jobs show as waiting, so start the check by hand right after such a change (as in §12). Old answers aren't kept in the meantime, because a version change usually means the old answers had a fault.
- **Reproducibility.** The blueprint says every label must be reproducible from the stored ad text and the labeller version. AI answers can differ between runs, so the stored answer becomes the third input. The new wording: a label is reproducible from the stored ad text, the labeller version, and the stored AI answer for that text and check version. **(Call; blueprint §5 is updated to match)**
- **Old rows** are tiny. Rows whose text no longer belongs to any job can be tidied up on the builder's schedule.

## 9. When it runs

**From the scheduler build (2026-12-12), the check runs four times a day, 2 hours after each collection, started by Supabase's scheduler** (`2026-12-10-supabase-scheduler-design.md`). The hourly schedule below is how it was first built.

- **A new scheduled workflow, "Sponsorship check", runs every hour.** **(Call)**
  - It has its own concurrency group (`sponsorship-check`) and a 45-minute time limit.
  - It doesn't share `collect-jobs`. GitHub keeps only one waiting run per group, and a newer one cancels it, so an hourly check could cancel a waiting collection.
  - It can also be started by hand (`workflow_dispatch`).
- **No job is ever posted twice.** A check run and a collection run (or `npm run check` on the founder's machine) may now post at the same time. So `postNewJobs` claims each job before sending it: one update that sets `channel_posted_at` only if it is still empty. If the send then fails, it releases the job again. **(Call)**
- **Each run, in order:**
  1. Bring labels up to the current `LABELLER_VERSION`, as collection does (`labelJobs`), so jobs from before a version change are in their new state.
  2. Read the results of any finished batches and store the answers.
  3. Send Sonnet the ads its rules call for (§6).
  4. Find live jobs in step 5 of §5 whose text has no row for the current check version. Send them, within the cap and the budget below.
  5. Wait for this run's batches, checking about once a minute, for up to 30 minutes in all. Store answers as they arrive, and send any Sonnet follow-ups within the same 30 minutes. Whatever isn't finished is picked up by the next run. In both trials, batches finished in 5–10 minutes.
  6. Relabel the jobs whose answer became final. Their `LABELLER_VERSION` is already current, so they are picked by job ID, not by version.
  7. Handle posted jobs that lost Sponsorship offered (§7).
  8. Post newly confirmed jobs to the channel with `postNewJobs`.
  9. Record the run in `runs`, under a new kind such as `checks`, which needs a migration for the kind list. Store the run's cost estimate in its stats.
- **Telegram report:** sent only when something happened or went wrong. **(Call)** That means answers arrived, labels changed, posts lost the label, the cap or budget was hit, or the run failed. A quiet hour sends nothing, so the founder isn't sent 24 reports a day. Posted jobs that lost the label are always in the report, even when the run failed.
- **Collection runs** as now. A new job that needs a check is labelled Open to all (`awaiting_check`). The next check run picks it up, usually within one to two hours of collection.
- **Per-run cap: 1,500 requests,** counting Haiku and Sonnet requests, follow-ups included. **(Call)** The first run (about 1,100 ads plus Sonnet follow-ups) may need two runs. A bug can't send the whole table.
- **Never sent twice.** A reading is never sent again unless the earlier request failed or expired. The batch ID is saved straight after the batch is created. If saving fails, the batch is cancelled.
- **Expired batches** (not finished within 24 hours) have their ads sent again in a later run.
- **No API key, no balance, or the API is down:** the check run fails and the report says why. Jobs waiting for a check stay Open to all and unposted. Collection is not affected.
- **Command:** `npm run check` runs the same steps by hand. Flags such as `--dry` (count only) and `--max=N` are the builder's choice.

## 10. Cost and money controls

**Prices** (per million tokens, from Anthropic's pricing page, checked 2026-12-07):

| Model | Input | Output |
|---|---|---|
| Haiku 5.5 | $0.10 | $0.50 |
| Sonnet 5.5 | $2 | $10 |

- Batches cost half.
- Cached instructions cost 0.1× to read on Haiku and 0.05× on Sonnet. Writing them to the 1-hour cache costs 2×.
- The instructions (about 1,900 tokens) are over the 512-token minimum for caching.

**Estimates, from the two trials:**
- about **$1.60** for the first run;
- about **$3–5 a month** after that;
- about $1.60 each time the check version changes.

Both trials together cost about $1.25.

**Controls**
- **A Console spend limit.** The founder sets a monthly limit in the Anthropic Console. **(Founder)** Recommended: $20 a month. **(Call)**
- **A monthly budget in code: $15.** **(Call)** Each run adds up this month's check runs, using the cost estimates in their stats. Once the total passes $15, the run sends nothing new: it only reads results already sent for. The report says so.
  - **It guards against faults.** A fault that sends the same ads every hour would run up about $50 a day before the Console limit stopped it. The budget stops it at $15.
  - **It is a ceiling, not the expected spend.** A normal month costs $3–5. The headroom covers the first run, check-version changes (about $1.60 each) and busy months. Hitting the budget would leave new ads waiting as Open to all, so it should only be reached by a fault.
  - **It is one constant in the code,** easy to change.
- **The per-run cap** (§9).
- **Cost in every report.** It shows the run's estimated cost and the month's total, worked out from token counts and the prices above. **(Call)** The month's total comes from `runs`, so tidying old check rows doesn't lower it. `check:eval` prints its own cost and isn't included.
- **An empty balance.** If the balance runs out, the API refuses requests. That is the "no balance" case in §9: nothing turns green.

## 11. Testing

- **Test-first for the pure parts:**
  - which ads need a check (§5);
  - who reads what, and when Sonnet re-reads (§6);
  - the quote check, including fragments cut from a refusal;
  - the final answer, including the confidence floor of 70;
  - which failures count as attempts;
  - `decideLabel` and `labelJob` with an answer;
  - the job page wording for each new reason (`explainLabel`);
  - the monthly budget stop;
  - building a request, including the cached instructions and the schema;
  - turning a batch result into an answer: succeeded, errored, expired, `max_tokens`, refusal, bad JSON.
- **Database tests** (`*.db.test.ts`, inside rolled-back transactions as now):
  - storing answers;
  - finding texts that need a check;
  - relabelling and posting once an answer is final;
  - collection keeping a confirmed job green;
  - never posting a job that is waiting for a check;
  - two posting runs at once never posting the same job;
  - a job that loses the label being handled once, not every hour;
  - deleting a post under 48 hours old, editing an older one, and editing when a delete fails;
  - recording a post Telegram can't find as already gone, while network, rate-limit and "chat not found" errors are retried.
- **A fake Anthropic client** in tests stands in for batch create, status and results. **(Call)**
- **The checkset test** (`sponsorship.checkset.test.ts`) keeps guarding the rules, refusals above all.
- **A by-hand prompt check, `npm run check:eval`.** **(Call)**
  - It sends the hand-checked check set through the real models in a batch.
  - It reports every answer that differs from a person's, and fails if any final answer is `offered` where a person said not.
  - It costs about $0.50 a run. Run it before any check-version change. It is never part of `npm test`.
  - The check set stores only each ad's sponsorship sentences, so a few "missed" offers it reports are artifacts of the missing context, not real misses. Omnea was one in the trial.

## 12. Rollout

1. **Founder:**
   - add `ANTHROPIC_API_KEY` as a GitHub repository secret;
   - confirm the Console spend limit and balance.
2. **Founder:** run `npm run db:migrate`.
3. Push.
4. **Founder:** start "Sponsorship check" by hand from the Actions tab rather than waiting for the hour.
   - Until it finishes, the jobs the rules call offers show as Open to all. Expect about 20–40 minutes.
   - If the cap splits the first check, the rest follows in the next hourly run.
   - If a collection runs first, it relabels everything and the same thing happens until the next check.
5. **Founder:** read the report. It lists the posted jobs that lost Sponsorship offered, which will include the five known wrong jobs, and what happened to their posts (§7).

**Documents updated in the same change:**
- **Blueprint §4:** this is the first approved AI use, with a link here.
- **Blueprint §5:**
  - the labeller now includes the AI check;
  - the reproducibility wording from §8.
- **Blueprint §8 hosting:** the hourly check.
- **README:**
  - `ANTHROPIC_API_KEY` in the `.env.local` table and the repository secrets line;
  - the new commands.

## 13. Evidence behind the decisions

**Trial, 2026-12-07** (batch, cached, about $1.06):
- **The hand-checked set (419 answers):** no wrong offers from Haiku, from Sonnet, or from the two together.
- **The five wrong jobs:** all corrected.
- **The other rule offers:** 254 of 255 confirmed. The last, Apolitical's "UK national or visa holder preferred, but not a dealbreaker", came back unclear. The founder ruled it Open to all.
- **200 ads the rules found no answer in:** one real offer found (Inspiring Vet Care, job #27767).
- **Quotes:** none fabricated.

**Follow-up, 2026-12-08** (about $0.19):

| Group | Ads | Final offers |
|---|---|---|
| Ads with both a refusal and an offer sentence | 22 | 0 |
| Other refusals | 200 | 0 |
| Ads with no visa words | 200 | 0 |

- **Haiku alone was wrong on 8 ads.** It said *offered* where the ad required an existing right to work:
  - Arondite (2 ads);
  - Ellison Institute (6 ads), "can consider sponsorship on a case-by-case basis" next to "must have the right to work permanently".
- **Sonnet caught all 8,** but was only 55–70% sure on Ellison. So sending refusals to the AI adds the only route by which a refusal could turn green. That is why refusals stay final.
- **The reworded confidence instruction works.** Clear "not offered" answers now score 80 or more.

## 14. Left to the builder

- Table and column design, module layout, and how jobs find their answer (a join on a stored fingerprint, or a lookup in code).
- Label reason names.
- Polling interval, retry details and how the 30-minute wait is spread.
- How the run report is laid out.
- Ads too long for a sensible request. They are rare. Any shortening must keep every sentence with visa words, and the quote check and the fingerprint must use the text actually sent.
- How a job that lost the label is recorded, so it is handled once (for example a timestamp column on `jobs`).

## Appendix A. Request settings and instructions

**Settings for both models**
- `max_tokens: 4000`.
- **System prompt:** the instructions below, as one text block, with `cache_control: { type: "ephemeral", ttl: "1h" }`.
- **User message:** `<ad>\nJob title: {title}\n\n{description_text}\n</ad>`.
- `output_config: { effort: "medium", format: { type: "json_schema", schema } }`.
- Batch requests use `client.messages.batches.create`. The `fallbacks` parameter isn't allowed in batches.

**Schema**
```json
{
  "type": "object",
  "properties": {
    "evidence": { "type": "string" },
    "decision": { "type": "string", "enum": ["offered", "not_offered", "unclear"] },
    "confidence": { "type": "integer" }
  },
  "required": ["evidence", "decision", "confidence"],
  "additionalProperties": false
}
```

**Instructions (system prompt), word for word**

```text
You check job ads for a UK job board that lists jobs at employers licensed to sponsor UK work visas. For each ad, decide whether the employer offers UK visa sponsorship to the person who gets this job.

Reply with:
- evidence: the one sentence your decision rests on, copied exactly, character for character, from the ad (keep its punctuation and any leading bullet). Use an empty string only when the ad says nothing about sponsoring a visa for the applicant.
- decision: offered, not_offered or unclear.
- confidence: how sure you are that your decision is correct, from 0 to 100. 100 means certain, 50 means it could go either way. A clear refusal, or an ad that never mentions visas, is a certain not_offered (high confidence), not a low number.

offered: the ad tells applicants the employer can sponsor or support a UK work visa for this job. Brief or conditional offers count: "Visa sponsorship available", "- Full visa sponsorship" in a list of benefits, "visa sponsorship for exceptional candidates", "may be considered", "where applicable", "available for the right candidate", "we can provide visa assistance".

not_offered, when either:
1. The ad refuses: the employer can't or won't sponsor, or applicants must already have the right to work in the UK, or must not need sponsorship now or in the future. A refusal for this job wins over a general offer elsewhere in the ad (for example a company-wide "we sponsor visas" plus "this role is not eligible for sponsorship"). A caveat such as "we can't sponsor every role and every candidate" next to an offer is not a refusal.
2. The ad never says the employer will sponsor the applicant. Sponsorship mentioned only in these ways is not an offer:
   - the work of the job itself: running the employer's sponsor licence, assigning Certificates of Sponsorship, visa casework, immigration compliance, HR or global mobility duties;
   - a skill or experience the applicant should have, such as "knowledge of UK visa sponsorship";
   - a heading on its own, such as "Immigration & Visa Sponsorship", unless the text under it offers sponsorship to applicants;
   - other meanings of sponsor: events, sports teams, marketing or brand sponsorship, clinical trial sponsors, GMC sponsorship for doctors, export licences;
   - visas for other countries only (US H-1B, green card, UAE residence, EU Blue Card), unless UK sponsorship is offered too;
   - routine checks such as "subject to right to work checks" or "you will be asked for right to work documents": neither an offer nor a refusal;
   - a preference such as "UK nationals preferred", or telling applicants to discuss sponsorship with the hiring manager, that it is decided role by role or only for certain roles, or pointing them to government guidance: this leaves it open, so not_offered.

unclear: only when the wording genuinely could be read either way and you cannot decide.

Examples (sentence, decision, why):
{examples}
```

**Examples.** Each one appears as `- "{sentence}" -> {decision} ({why})`, with the sentence JSON-quoted. The `({why})` is left out when it is empty.

| Sentence | Decision | Why |
|---|---|---|
| Visa sponsorship: We do sponsor visas! | offered | |
| - Relocation support, including visa sponsorship and allowance | offered | a benefit |
| Visa Sponsorship: Available for the right candidate | offered | conditional, still an offer |
| ControlAI can provide visa assistance for exceptional candidates we hire into the UK, but not the US. | offered | |
| We can sponsor visas for the UK (not Spain). | offered | UK offered |
| Visa sponsorship: We do sponsor visas! However, we aren't able to successfully sponsor visas for every role and every candidate. | offered | a caveat, not a refusal |
| We welcome applications from candidates who require visa sponsorship. | offered | invites people who need sponsorship |
| We do not sponsor visas. | not_offered | refusal |
| Please note this role is subject to a DBS check and you must have the right to work in the UK. | not_offered | must already be allowed to work |
| Lincoln International is not currently hiring individuals for this position who now or in the future require sponsorship for employment visa status. | not_offered | refusal |
| - Having an existing right to work in the UK | not_offered | must already be allowed to work |
| - Own visa sponsorship, renewals, and international relocations | not_offered | the job's own duties |
| - Familiarity with UK HR compliance and visa sponsorship | not_offered | a skill the applicant needs |
| - Company-sponsored sports teams and fitness events | not_offered | another meaning of sponsor |
| We sponsor H-1B visas for this role. | not_offered | a US visa only |
| Candidates who may require visa sponsorship should discuss this with the hiring manager. | not_offered | leaves it open |
| Visa sponsorship: UK national or visa holder preferred, but not a dealbreaker | not_offered | a preference, not a promise to sponsor |
| Employment is subject to satisfactory right to work checks. | not_offered | a routine check, says nothing either way |
| We cannot support GMC sponsorship for doctors joining us. | not_offered | registration as a doctor, not a visa |
| - Unable to sponsor or obtain export licenses for this role. | not_offered | export control, not visas |
