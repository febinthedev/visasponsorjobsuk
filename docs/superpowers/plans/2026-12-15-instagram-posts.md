# Instagram post maker: build plan

**Date:** 2026-12-15.

**Design:** `docs/superpowers/specs/2026-12-15-instagram-posts-design.md`, approved by the founder on 2026-12-15. Read it first, with the mockups beside it. This plan doesn't repeat its rules, its slide words or its reasons.

**Goal.** An admin-only page, built for a phone, that makes round-up and weekly-numbers posts in three designs, with slides to save and a caption to copy.

**The founder stops the build three times:**

| Stop | After | What the founder does |
|---|---|---|
| 1 | Task 5 | Looks at the real slides in all three designs, before the page is built |
| 2 | Task 6 | Commits, then runs the migration on the live database |
| 3 | Task 9 | Uses the page on the computer and makes a post with it |

Testing on the phone comes after the current site is live (Task 10).

## Shape of the build

**New, in `src/lib/posts/`:**

| File | Job |
|---|---|
| `fields.ts` | The 17 fields: their words, people, uniform, and which jobs belong (design §4.1) |
| `places.ts` | A job's town or towns |
| `suitable.ts` | Is this job fit for a post? (design §6) |
| `pick.ts` | Picks six jobs, and the next one for a swap |
| `counts.ts` | Weekly totals, towns, and "more on our channel" |
| `words.ts` | Every sentence on the slides, and the captions (design §4.2 and §7) |
| `candidates.ts` | The one database query that all of the above work from |
| `store.ts` | Saves and reads posts |
| `draw/` | The pictures, the three designs, text fitting, and turning a slide into a PNG |
| `assets/` | Four font files, two emoji pictures, and their licences |

**New, elsewhere:**
- `src/lib/auth/admin.ts`: the admin check for actions and images;
- `src/app/admin/posts/`: the page, one post's page, the actions and the image route;
- `src/components/posts/`: the three steps;
- one migration, with two tables. **No new packages.**

**Edited:** `src/db/schema.ts`, `src/components/user-menu.tsx`, `next.config.ts` (only if Task 7 shows the fonts are left out of the build), `README.md`, the blueprint and the design's status line.

**Names used throughout:**
```ts
type Design = "name_badge" | "landing" | "chat";
type PostKind = "round_up" | "weekly_numbers";

// One live Sponsorship offered job that is on the Telegram channel.
type Candidate = {
  id: number; sponsor_id: number; title: string; employer: string; category: string | null;
  locations: string[]; salary_min: number | null; salary_max: number | null;
  employment_types: string[]; posted: Date; apply_url: string; system: string;
  label_reason: string; label_evidence: string | null;
  used: boolean; // already in a post marked as posted
};

// What a post shows, copied in when its slides are made, so all its images agree.
type RoundUpFacts = { kind: "round_up"; field: FieldKey; place: string | null; jobs: SlideJob[]; total: number; more: number; credit: boolean };
type NumbersFacts = { kind: "weekly_numbers"; total: number; towns: { name: string; n: number }[]; from: string; to: string; credit: boolean };
```

## Already checked (2026-12-15)

- **Next.js's image maker draws the first slide of all three designs**, in 0.1 to 0.8 seconds each.
- **It also runs inside Vitest.** A throwaway test, now deleted, drew a 1080 × 1350 PNG, with an emoji picture placed after wrapped words. So the tests can draw real slides.
- **One query is enough.** There are about 2,900 candidates, so the page reads them once and does the picking and counting in plain TypeScript, where every rule is easy to test. **(Call)**
- **The place-name list can't decide what's a town.** `UK_PLACES` lacks Redhill, for example, and includes counties and "England". Every job has already passed the UK check, so `places.ts` rejects what isn't a town instead (Task 2).
- **The emoji are Noto's, not Twemoji's.** Twemoji pictures require a credit on each use; Noto's are Apache 2.0. They'll look slightly different from the mockup. **(Call)**
- **One account is already an admin.**
- **The Next.js docs don't say whether `'use cache: private'` works in an image route.** So the route and the actions use their own small check instead of `getCurrentUser` (Task 7).

## Rules for every task

- Test first, and see each test fail for the right reason.
- Tests use the local Supabase only. The live database is only ever read by the build; the founder runs the migration.
- Before writing a page, route or action, read its guide in `node_modules/next/dist/docs/` (AGENTS.md).
- List a folder before creating a file in it, and change the founder's files surgically.

---

## Task 0. Docker (founder)

Open Docker Desktop before Task 6. Tasks 1 to 5 don't need it.

## Task 1. Real examples to test with

A throwaway script reads the live database, read-only, and saves public job facts to `src/lib/posts/fixtures/examples.json`:
- about 12 titles for each healthcare profession, plus the traps: "Consultant Paramedic", "Nursery Nurse", "Consultant Clinical Psychologist", "Consultant Pharmacist", "Physician Associate";
- about 60 different location values, including "TBC", "CTM Wide", "Kent", "Redhill, Surrey", "London (London Bridge)", "Cardiff, London" and the spellings of London;
- pay ranges that look misread.

Claude writes the right answer beside each example by reading it, not by running the code. Delete the script afterwards.

**Check:** the file holds no description text and no personal details.

## Task 2. Fields, towns and suitability

**`fields.ts`:** `FIELDS`, and `inField(job, key): boolean`.
- The healthcare professions need the `healthcare` category and a matching title. The rest match on the category alone.
- A job can be in "All healthcare" and one profession, but never in two professions. The first match wins, in this order: nursing, midwives, therapists, psychology, pharmacy, imaging, doctors. Doctors come last because "Consultant" appears in the others' titles.

**`places.ts`:** `townOf(locations): string | null` and `townsOf(locations): string[]`.
- Split each location at commas and brackets, and take the first part that is a town.
- Not towns: countries and "UK", counties and regions (a short list in the file), "Remote", "TBC", "Various", "Multiple", "Nationwide", and anything ending in "wide".
- Compare towns through `normPlace`, so "King's Lynn" and "Kings Lynn" count as one. Show the commoner spelling.

**`suitable.ts`:** `isSuitable(job): boolean`, the rules in design §6.

**Tests:**
1. Every fixture title lands in the right field, and every fixture location gives the right town or none.
2. Each suitability rule has one job that passes and one that fails **only** that rule.
3. Pay at the edges: £15,000 passes and £14,999 fails; an upper end of exactly double passes.
4. A job with no stated hours passes. One that's only part-time fails. One that's both full-time and part-time passes.
5. Titles of 70 and 71 characters.

## Task 3. Picking and counting

**`pick.ts`:**
- `pickJobs(candidates, { field, place, skip }): Candidate[]` fills six places one at a time. Each time it takes the suitable job with the fewest jobs already picked from its employer, then from its town (ignored when a place is chosen), then a title of 45 characters or fewer, then the newest, then the lowest ID, so the same data always gives the same six.
- `nextJob(candidates, { field, place, skip, keep }): Candidate | null` uses the same order for a swap, given the five jobs kept.
- `byPay(jobs)`: highest starting pay first.
- `choices(candidates)`: the fields with at least six unused suitable jobs, with their counts; and for each field, the towns with at least six such jobs from at least three employers.

**`counts.ts`:**
- `weekly(candidates, now)`: jobs posted today or in the six days before, by London date, and the towns in order.
- `moreOnChannel(candidates, field, place, shown)`: design §3.1. It counts **every** candidate in the field and place, not only suitable ones.

**Tests:**
1. Six different employers are used when they exist; a second job from one employer appears only when they don't.
2. Used, skipped and unsuitable jobs never appear, including after six swaps in a row. With no jobs left, `nextJob` gives `null`.
3. A field with five suitable jobs isn't offered; one with six is. A town with six jobs from two employers isn't offered.
4. The week's edges: a job posted six days ago counts, and one posted seven days ago doesn't. Run it at 00:30 and 23:30 London time, in June and in December.
5. A job in two towns counts once in the total and once in each town. All the spellings of London make one town.
6. `moreOnChannel` with exactly six jobs gives 0.

## Task 4. Words and captions

**`words.ts`:**
- `slideWords(facts, design)`: one entry per slide, with its text in named parts.
- `sponsorship(job, design)`: the quote and whose words it is, or the short line (design §3.1).
- `caption(facts)`: design §7. `credit` is true when any job shown, or counted in the weekly total, came from `nhs_jobs` or `teaching_vacancies`.
- **The website line is left out.** A single constant, `SITE_IS_LIVE = false`, adds it when the founder says the site is live.

**Tests:**
1. A table of every field, with and without a place, against the exact first-slide sentence for each design. It includes "an engineering job" and the "Any field" wording.
2. `more: 0` gives "More jobs on our Telegram channel" in every design, and 1 gives "1 more", with "job" in the singular.
3. The NHS notice is always the shortened quote. A 110-character quote is shown, and a 111-character one becomes the short line.
4. The credit line appears with one NHS job among six, and not with none.
5. Every caption is at most 2,200 characters, Instagram's limit, with six 70-character titles; and has at most five hashtags.
6. **No slide or caption ever contains "guarantee".** This is the design's first anti-goal.

## Task 5. Drawing the slides

**Assets:** download the static TTF files for Atkinson Hyperlegible Next (600 and 800) and Familjen Grotesk (600 and 700), and the two Noto emoji as SVG. Save each with its licence.

**`draw/`:**
- **Pictures,** rewritten from the mockups' `drawing.js` as typed functions that return an SVG string:
  - `landscape`, different for each post because it's drawn from the post's ID;
  - `fieldChart`, which returns the fields **and** where each town's label goes, because the labels are drawn as normal text;
  - `worker`, with four uniforms. **The hoodie and the shirt and blazer are new,** drawn to match the first two.
- **Designs:** `name-badge.tsx`, `landing.tsx` and `chat.tsx`. Each is a plain component that takes words and facts. Flexbox and inline styles only.
- **`fit.ts`:** `fitSize(text, { width, lines, sizes })` picks the largest size at which the text fits, measured with the font's own letter widths. It never returns a size below the design's minimums (§4).
- **`render.ts`:** `renderSlide(facts, design, postId, n): Promise<Buffer>`. Fonts are read once.

**Tests:**
1. Every design draws every slide of both kinds of post, as a 1080 × 1350 PNG.
2. The worst case draws in every design: a 70-character title, a 66-character employer, the longest town name, "£100,000 to £200,000" and "12,345".
3. `fitSize` never goes below its minimum, and the worst-case texts fit at the size it picks.
4. The same post draws the same picture twice, and two posts draw different landscapes.
5. Drawing works with the network blocked, so no emoji or font comes from outside.

**Then look.** A test can't see overlapping text. Render one contact sheet per design into the scratchpad, with all eight round-up slides, both numbers slides, the worst case and every uniform. Claude checks each image against the mockups and fixes what's wrong.

**Stop 1: the founder looks at the contact sheets.** Nothing continues until they're happy with the slides, because it's cheap to change them now.

Then the handoff: `git add .` / `git commit -m "Draw the Instagram slides in three designs"` / `git push`.

## Task 6. Saving posts

**`src/db/schema.ts`,** following its conventions (a comment on every column, `pgTable.withRLS`, checks on text columns):

`social_posts`
| Column | Notes |
|---|---|
| `id` | the usual identity |
| `platform` | `instagram` |
| `kind` | `round_up` or `weekly_numbers` |
| `design` | `name_badge`, `landing` or `chat` |
| `field`, `place` | empty for weekly numbers; `place` is also empty for anywhere in the UK |
| `skipped_job_ids` | jobs swapped out of this post; empty list by default |
| `facts` | jsonb; empty until the slides are made |
| `caption` | empty until the slides are made |
| `created_at` | |
| `posted_at` | empty until marked as posted |

`social_post_jobs`: `post_id` and `job_id` (together the primary key, both deleted in a cascade), `position`, and an index on `job_id`.

**`candidates.ts`:** `loadCandidates(conn)`, with `brand` and `recent` from `src/lib/jobs/queries.ts`. `used` is true when the job is in a post whose `posted_at` is set.

**`store.ts`:** `startPost`, `swapJob`, `pickAgain`, `makeSlides`, `saveCaption`, `markPosted`, `unmarkPosted`, `getPost`, `unfinishedPost` (started in the last 7 days and not posted) and `suggestedDesign` (never used first, then the one posted longest ago).
- `swapJob` and `makeSlides` each run in one transaction, so a double tap can't leave five jobs or seven.
- In step 2 a swapped job takes the old one's row, so the list doesn't jump about. The slides are put in pay order when they're made. **(Call)**
- `getPost` also says which of the post's jobs have since closed, lost their label or been deleted.
- **Swapping a closed job in step 3** makes the slides and the caption again. The page says that any caption edits were replaced. **(Call)**

**Tests (database):**
1. `loadCandidates` leaves out jobs that are closed, unlabelled, Open to all, older than 3 months, not on the channel, or withdrawn from it.
2. A job is `used` only once its post is marked as posted, and not after that's undone.
3. `facts` stay the same after a job's title changes, and after the job is deleted.
4. A swapped-out job doesn't come back in this post, but can appear in another.
5. Two swaps at the same moment leave exactly six jobs.
6. A closed job and a deleted job are both reported.
7. `suggestedDesign` with no posts, with one, and with all three used.

**Then:** `npm run db:generate`, read the SQL, `npm run db:local:migrate`, and `npm test`.

**Stop 2: the founder commits and runs the migration.** It only adds two tables, so nothing live changes.
```
git add .
git commit -m "Store Instagram posts and pick their jobs"
git push
npm run db:migrate
```

## Task 7. Who can do what, the actions and the images

- **`src/lib/auth/admin.ts`:** `isAdmin(): Promise<boolean>`, from the verified session (`getClaims`) and `getRole`, with no cache directive.
- **`src/app/admin/posts/actions.ts`:** one server action for each change in `store.ts`. Each checks `isAdmin()` first, then checks its input: the field, place and design must be ones the page offers, IDs must be whole numbers, and a caption is at most 2,200 characters.
- **`src/app/admin/posts/[id]/slides/[n]/route.ts`:** returns the PNG with `Cache-Control: private, no-store`. Anyone else gets a 404, as does a slide or post that doesn't exist.

**Tests:**
1. Every action, called by a signed-out visitor and by a normal user, is refused **and changes nothing in the database**. The test goes through the file's exports, so a new action without a check fails it.
2. The image route gives those two a 404, and an admin a PNG with the private header.
3. Bad input is refused: a made-up field, a place with too few jobs, slide 9 of 8, slide "abc".

**Check the build carries the fonts.** After `npm run build`, the image route's `.nft.json` file must list all four fonts and the flag emoji. If it doesn't, add them with `outputFileTracingIncludes` in `next.config.ts`. Without this, the images would work here and fail on the live site.

## Task 8. The page

- **`/admin/posts`:** step 1. Calls `requireAdmin("/admin/posts")` inside `Suspense`, like the profile page.
- **`/admin/posts/[id]`:** step 2 until the slides are made, then step 3. So a refresh, or coming back from Instagram, opens the right step.
- **Fresh data:** the page waits for `connection()` before it reads the database, because Next.js otherwise rejects the random values the database driver uses (see the note in `src/lib/auth/session.ts`). `npm run build` shows whether that's right.
- **Components** in `src/components/posts/`, from the site's existing buttons, fields and alerts, following `admin-page.png`:
  - **`choose-form.tsx`:** the choices come with the page, so changing the field updates the towns at once. "Any field" without a place disables the button and says "Choose a place".
  - **`job-list.tsx`:** one job's Swap shows that it's working without blocking the others.
  - **`share-post.tsx`:** loads every slide once, and uses the same files for the preview and for saving.
- **Saving** uses the phone's share sheet (`navigator.share` with files). The button turns on only when every slide has loaded, because phones refuse to share if the files are fetched after the tap. If `navigator.canShare` says no, each slide gets its own save link.
- **Copying the caption** confirms with "Copied". If copying fails, the text is selected and the page says to copy it by hand.
- **Account menu:** "Create posts", for admins only.
- **Accessibility:** every slide has its words as alternative text; the swipe area works with a keyboard; buttons are at least 44 pixels high.

**Tests (rendering, as in `login-form.test.tsx`):**
1. Step 1 shows only the fields and towns it's given, with the suggested design chosen.
2. Step 2 shows six jobs, each linking to its ad. With none left, the button says so.
3. Step 3 shows the caption, a warning that names the closed job, and "Mark as posted" or "Undo".
4. The menu link is there for an admin and not for a normal user. If the open menu can't be rendered in a test, move the list of links into a small function and test that.

**Walk through it in a real browser,** on the **local** Supabase with made-up jobs and a made-up admin, in a phone-sized window, using a throwaway script in the scratchpad:
- a round-up from step 1 to "Mark as posted", with two swaps and a refresh at every step;
- a weekly numbers post;
- a job that closes between steps 2 and 3;
- a normal user and a signed-out visitor, who get nowhere.

Compare screenshots with `admin-page.png`.

## Task 9. Final checks and the handoff

**Mutation checks, each restored afterwards.** Each must be caught by a test:
1. Remove the admin check from one action, then from the image route.
2. Count all suitable jobs, instead of only those on the channel, in "more on our channel".
3. Let a job swapped out return.
4. Drop the upper pay limit.
5. Change "open to people who need a visa" to "with a guaranteed visa".

**Final checks:** the full `npm test` with the local Supabase running; `npx tsc --noEmit`; `npm run lint`; `npm run build`; a check that nothing secret is in the changes.

**Docs:**
- **README:** how to make a post, and where the designs live;
- **blueprint:** a short entry for the post maker;
- **design:** the status becomes "built, waiting for the phone test";
- **this plan:** the task notes.

**Commands for the founder:**
```
git add .
git commit -m "Add the admin page that makes Instagram posts"
git push
```

**Stop 3: the founder uses it on the computer.** Run `npm run dev`, open http://localhost:3000, sign in, and choose "Create posts" in the account menu. Make one real post in each design. This uses live jobs and the migration from stop 2.

## Task 10. On the phone (after the site is live)

1. **Put the current site live.** GitHub has no deployments recorded for this repo, so pushing code doesn't update visasponsorjobsuk.com. This needs its own short checklist: the Vercel project, its settings and keys, and Google sign-in for the live address. Claude writes it when the founder is ready.
2. **The founder tests on their phone:**
   - save all eight slides in one go;
   - post them to Instagram in the right order;
   - paste the caption;
   - mark the post as posted.
3. If saving all eight at once doesn't work on that phone, the separate save links are the fallback, and Claude looks into why.
4. Set `SITE_IS_LIVE` to true.
5. The founder puts the Telegram invite link made for Instagram in the bio (design §9).

Only then does the design's status become "built".

## Task notes

**Tasks 1 to 5 (2026-12-16): built, and the founder approved the slides (Stop 1).**

- **Changes at Stop 1 (2026-12-16):** the founder asked for clearer words on Landing and The chat, and "Nurses wanted" instead of "Your name here", so that design is now called The board (design §4.2). In code it's still `name_badge`. The 👇 emoji and its licence file are gone, so one emoji is left.
- **Files beyond the plan:** `types.ts` (shared shapes), `facts.ts` (`slideJob`, `roundUpFacts`, `numbersFacts`: what gets copied into a post), `draw/fonts.ts`, `draw/geometry.ts` and `draw/parts.tsx`.
- **Different from the plan:** `placeLabel` replaces `townOf`. `fitSize` takes a height instead of a number of lines, so smaller text may use more lines.
- **The rules were checked against all 2,957 live jobs,** not only the examples. That moved "GP Administrator" and "GP Practice Manager" out of Doctors, and put "Consultant Neurophysiologist" in. 2,016 jobs suit a post.
- **`next/og` traps:**
  - Never use `textWrap: "balance"` together with `wordBreak: "break-word"`: it can loop forever and freeze the server. `Text` in `parts.tsx` keeps them apart, and a test checks it.
  - Fragments are laid out side by side: use `Column`.
  - A style set to `undefined` is an error.
  - A picture inside a rotated box has its edges trimmed.
- **Characters our fonts lack** (Chinese, for example) would be fetched from Google Fonts while drawing. No live job had any on 2026-12-16.
- **For Task 7:** the fonts are read from `src/lib/posts/assets` through `process.cwd()`. Check that a production build includes that folder.

**Task 6 (2026-12-16): built; the founder ran the migration on 2026-12-17 (Stop 2).**

- **Different from the plan:** `swapJob` is `swapJobs(conn, postId, jobIds)`. It fills every empty place, so step 3 can replace all the gone jobs in one go, and `swapJobs(conn, postId, [])` fills the place of a job that was deleted.
- **What the functions give back:** `startPost` gives the post's ID, or `null` when there aren't enough jobs. `swapJobs`, `pickAgain` and `makeSlides` give `false` when they couldn't, and then nothing has changed.
- **`gone` in `getPost`** also covers a job whose ad changed so that it no longer fits a slide, such as one that dropped its pay. `makeSlides` gives `false` while anything is in it, or while a place is empty.
- **Weekly numbers need five towns,** because Landing says "These five places have the most". `startPost` gives `null` with fewer.
- **A posted post can't be changed** until that's undone. Its caption still can.
- **For Task 8:** a deleted job leaves five jobs in step 2, and its title is no longer known, so `gone` can't name it there. The page should say that one was removed and offer to fill the place.

**Task 7 (2026-12-17): built.**

- **The actions** throw "Not allowed" for anyone but an admin, and "Bad request" for input the page couldn't send. `startPostAction` opens the new post, or gives `false` when the field and place aren't ones the page offers. The others give what the store gives.
- **The actions' test** has a list of every action with input that changes something. It checks that each is refused, and that the same call by an admin does change something, so the refusal is real. A new action can't be added without adding it there.
- **/admin is already guarded by the proxy,** which sends signed-out visitors to sign-in and other users home. The actions and the image route check again, because they can be called directly.
- **The build carries the fonts:** the image route's `.nft.json` lists all four fonts and the flag, so `next.config.ts` needed no change.

**Task 8 (2026-12-17): built.**

- **Step 1's design pictures** are three small copies of each design's first slide, in `public/post-designs/`, drawn once from the real drawing code. If a design's first slide changes, draw them again. **(Call)**
- **Step 2** says "Picked from {n}": the suitable jobs in the post's field and place. `room` in `pick.ts` also counts the jobs a swap could still bring in; with none left, each Swap says "None left", and "Pick 6 different jobs" needs six.
- **A deleted job** (see the Task 6 note): step 2 says "1 job was deleted after it was picked" and offers "Pick a new job", which fills the place.
- **Alternative text:** `slideText` in `words.ts` joins a slide's words. Each job's sponsorship words now come last in `slideWords`, so the text follows the slide's reading order ("Do they sponsor visas?" before "Their ad says"). The slides themselves didn't change.
- **Swapping a closed job in step 3** makes the slides and caption again, so caption edits are lost then (design §8).
- **Walked through in Chrome at phone size** on the local Supabase, with made-up jobs and users: signed out goes to sign-in, a normal user goes home, and an admin made a round-up through to posted, with two swaps, a refresh at every step, a caption edit, Copy, Undo and posted again. Also a weekly numbers post, Any field needing a place, a job closing in step 2 and another in step 3, a job deleted in step 2, and a place with no jobs left to swap in. No errors in the browser.

**Task 9 (2026-12-17): done.**

- **The five breaks,** in seven versions (the admin check in one action and in the image route; jobs not on the channel and jobs taken off it), were each caught by a test and restored.
- **Docs:** an "Instagram posts" section in the README, a goal in the blueprint (§3), and the design's status.
- **Next is Stop 3:** the founder makes a real post in each design on the computer.
