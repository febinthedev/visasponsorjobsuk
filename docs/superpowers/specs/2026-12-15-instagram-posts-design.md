# Instagram post maker: design

**Status:** approved by the founder (2026-12-15). Built on 2026-12-17, waiting for the phone test (plan Task 10). Build plan: `docs/superpowers/plans/2026-12-15-instagram-posts.md`.

**Approved mockups** (in `2026-12-15-instagram-posts-mockups/`):
- the three post designs: `designs.png`, or `designs.html` in a browser;
- the admin page at phone size: `admin-page.png`, or `admin-page.html`;
- the drawing code behind the pictures: `drawing.js`, a reference for the builder rather than product code.

**(Founder)** marks the founder's decisions. **(Call)** marks choices made while writing this, which the founder can change.

## 1. Why

International students and workers abroad struggle to find UK jobs that sponsor. The site and its Telegram channel already collect those jobs, but these people have never heard of either. Instagram is where they can be reached.

The founder works alone and posts by hand, so making a good post has to take a few minutes on a phone.

**It's working if** the founder can make a post in under five minutes, and people join the Telegram channel from Instagram (§9 says how to count them).

## 2. Goals, non-goals, anti-goals

**Goals (Founder, 2026-12-15):**
- An admin-only page that makes Instagram posts from the site's own jobs and numbers.
- Posts that bring new people to the **Telegram channel first**, and the website second.
- Posts that **grab attention in an instant** and are **easy to read and understand**.
- A page built for a phone, because the founder posts mostly from one.

**Non-goals (for now):**
- **Publishing automatically.** The founder posts by hand. (Founder)
- **Other platforms.** They come later; the stored data already names the platform. (Founder)
- **Videos.** Remotion is a possible next project (§10).
- **Advice posts and single-job posts.** The founder chose round-ups and numbers.

**Anti-goals: failures even if it works technically.**
- A post that promises a visa. NHS ads *welcome* people who need sponsorship; they don't guarantee it. Posts say "open to people who need a visa", never "visa guaranteed".
- A wrong fact on a slide: misread pay, a closed job, or a number that doesn't match the database.
- Text too small, cut off or overlapping.
- Anything that looks official or borrowed: no NHS, employer, Home Office or Telegram logos. Employers' names appear as plain text.

## 3. The two kinds of post

### 3.1 Round-up: 8 slides

| Slide | Content |
|---|---|
| 1 | The hook: what the six jobs are, and that they're open to people who need a visa |
| 2 to 7 | One job each: title, employer, town, pay, hours if the ad states them, and the sponsorship line |
| 8 | How many more there are on the Telegram channel, and "Tap the link in our bio to join" |

**The sponsorship line:**
- Landing and The chat quote the ad's own words when the quote is 110 characters or shorter. The NHS notice is 163 characters, so it always uses the shortened wording in the mockups, ending "are welcome…". **(Call)**
- **Every quote says whose words it is,** just above it: "The employer's ad says" on Landing, "Their ad says" in The chat. Without that, "We can sponsor visas" reads as if VisaSponsorJobsUK sponsors the visa. (Founder, 2026-12-16)
- With no short quote, Landing says "The employer offers visa sponsorship" and The chat "They offer visa sponsorship".
- The board uses a short line with a tick instead:
  - "Visa applicants welcome" for the NHS notice (`nhs_notice`);
  - "Offers visa sponsorship" for every other Sponsorship offered job. **(Call)**

**The count on slide 8** is the live Sponsorship offered jobs in that field and place that are on the channel (`channel_posted_at` set, `channel_withdrawn_at` empty), minus the six shown.

### 3.2 Weekly numbers: 2 slides

1. **The count:** live Sponsorship offered jobs whose ads were posted in the last 7 days, today included, and that are on the Telegram channel. With it, the towns that have the most: three on The board and The chat, five on Landing.
2. **The Telegram slide,** as in the round-up, saying they're all on the channel. This is true because slide 1 counts only jobs that are there (on 15 December, every one was). **(Call:** the mockups showed only the first slide; the second is there because Telegram is the main goal.**)**

A town's count includes every job that names it, so a job in two towns counts in both. Spellings such as "London, UK" and "London, United Kingdom" count as one town.

## 4. The three designs (Founder: keep all three and mix them)

| Design | Idea | Pictures needed |
|---|---|---|
| **The board** (first called Your name here) | A worker with a board that says who is wanted | One uniform per field (below) |
| **Landing** | UK fields from a plane window. In the numbers post, bigger fields mean more jobs | Drawn by code, different for each post |
| **The chat** | A friend sends a job, and you ask "But do they sponsor visas?" | None |

- **A job in several towns** shows the first one, "and 2 more".
- Any design works with either kind of post. A post uses one design throughout.
- The page suggests the design used longest ago, so the profile stays varied.
- **Size:** 1080 × 1350 pixels, PNG.
- **Readable on a phone:** job facts are at least 45 pixels high in the image, and the site's name at least 38. Long titles shrink in steps and wrap; nothing is ever cut off.
- **Skin tones vary** from slide to slide on The board. Faces are never shown. **(Call)**

### 4.1 Fields, words and uniforms

Healthcare is about 80% of the sponsored jobs, so it's split into its professions. This gives far more different posts than nursing alone. **(Call)**

| Field on the page | Word in a sentence | "{people} wanted" on The board | Uniform | Suitable jobs, 15 Dec |
|---|---|---|---|---|
| Nursing | nursing | Nurses | Scrubs | 327 |
| Doctors | doctor | Doctors | Scrubs | 632 |
| Therapists | therapy | Therapists | Scrubs | 215 |
| Pharmacy | pharmacy | Pharmacy staff | Scrubs | 70 |
| Psychology | psychology | Psychologists | Shirt and blazer | 69 |
| Imaging | radiography | Radiographers | Scrubs | 36 |
| Midwives | midwifery | Midwives | Scrubs | 23 |
| All healthcare | healthcare | Healthcare staff | Scrubs | 1,648 |
| Business | business | Business staff | Shirt and blazer | 72 |
| Software and IT | tech | Tech staff | Hoodie | 23 |
| Finance | finance | Finance staff | Shirt and blazer | 21 |
| Engineering | engineering | Engineers | Hi-vis | 14 |
| Education | education | Education staff | Shirt and blazer | 12 |
| Sales | sales | Sales staff | Shirt and blazer | 9 |
| Marketing | marketing | Marketing staff | Shirt and blazer | 8 |
| Design | design | Designers | Shirt and blazer | 1, so hidden |
| Any field (needs a place) | (no word) | Staff | Shirt and blazer | depends on the place |

- **Four uniforms.** Scrubs and hi-vis are drawn in the mockups; the hoodie and the shirt and blazer still need drawing. The weekly numbers post wears hi-vis.
- **The healthcare professions come from the job title.** The site's other fields use the category already stored.
  - The counts above used simple title patterns. The builder tests the patterns against real titles, including traps such as "Consultant Paramedic" (not a doctor) and "Nursery Nurse".
- **"Other" isn't offered as a field,** because "6 other jobs" means nothing. Its jobs still count in "Any field" posts.

### 4.2 The words on the slides

`{field}` is the word from the table. When a place is chosen, "in the UK" becomes "in {place}", and the top of The board says the place instead of "United Kingdom".

| | The board | Landing | The chat |
|---|---|---|---|
| **Slide 1** | "United Kingdom" / "{people} wanted" / "6 jobs open to people who need a visa" | "6 {field} jobs worth the flight" / "All open to people who need a visa" | "Found you a {field} job in the UK 🇬🇧" / "But do they sponsor visas?" |
| **Job slides** | The facts, with the short sponsorship line | The facts, the town on a pin, and a white sign: "The employer's ad says" / the quote | The facts / "Do they sponsor visas?" / "Their ad says" / the quote |
| **Last slide** | "{n} more {field} jobs" / "Tap the link in our bio to join" | "{n} more on our Telegram channel" / "Tap the link in our bio to join" | "Where are you finding these??" / "This Telegram channel. It has {n} more" / "Link's in their bio" |
| **Numbers** | "New this week" / "{n}" / "UK jobs open to people who need a visa" | "{n} new UK jobs this week" / "All open to people who need a visa. These five places have the most." | "How many UK jobs take people who need a visa?" / "{n}" / "and that's just the new ones this week" |

| **Numbers, slide 2** | "All on our Telegram channel" / "Tap the link in our bio to join" | "All on our Telegram channel" / "Tap the link in our bio to join" | "Where are you finding these??" / "This Telegram channel. They're all on it" / "Link's in their bio" |

**Changed while building (2026-12-16):** "cities" became "places", because towns such as King's Lynn can make the list. In The chat, the town and hours moved from the small print at the bottom into the job's bubble, so they meet the 45-pixel minimum (§4). With no more jobs, The chat says "It has more jobs".

**Changed after the founder saw the slides (2026-12-16):**
- **Landing:** the quote moved onto its own white sign that names the employer, and our name moved to the opposite corner, because under the quote it read like a signature. The hours moved up under the pay.
- **The chat:** "Read the last line 👇" and "Any more?" became a question and its answer, because nobody could tell which line was meant.
- **The board:** "Your name here" became "Nurses wanted", because people couldn't tell what it meant. An ID card version (photo box, name and job fields, clip, barcode) was tried first and turned down, so it stays the plain blue and white board.

With "a" or "an" as the word needs ("an engineering job"). If no more jobs remain, the last slide drops the number: "More jobs on our Telegram channel".

## 5. The admin page

It follows the approved mockup. All three steps use the site's existing components and colours.

**Getting there:** a "Create posts" link in the account menu (`src/components/user-menu.tsx`), shown only to an admin.

**Who can open it:** admins only, through the rules already in `src/lib/auth/access.ts` and `requireAdmin`. Signed-out visitors go to sign-in, and other users go to the home page. The slide images need the same check (§8).

### Step 1: Choose
- **Round-up or Weekly numbers.** Weekly numbers hides the field and place, and goes straight to step 3.
- **Field:** only fields with at least six suitable jobs not used before (§6), each showing how many.
- **Place:** "Anywhere in the UK", or a town with at least six suitable jobs from at least three employers for the chosen field. On 15 December, 24 towns qualified for "Any field".
- **Design:** the three, with the suggested one already chosen.
- **An unfinished post** from the last 7 days shows as one line, "Continue your last post", so closing the browser doesn't lose it. **(Call)**

### Step 2: Check the jobs
- Six jobs, each with its title (a link to the ad), employer, town, pay and a **Swap** button. (Founder: the page picks, and the founder can swap any.)
- **Swap** brings in the next best job. A job swapped out doesn't return in this post.
- **Pick 6 different jobs** replaces all six.
- If no more suitable jobs are left, the button says so instead of failing.

### Step 3: Save and post
- The finished slides, to swipe through. They're the real image files, so what the founder sees is exactly what gets posted.
- **Save 8 slides to photos** opens the phone's own share sheet with every slide. If the phone can't share several images at once, each slide gets its own save button.
- **Caption:** editable, with a **Copy caption** button. Edits are kept.
- **Mark as posted** records the date. Those six jobs aren't picked again, and the design counts as used. Tapping it again undoes it, in case of a mis-tap. **(Call)**
- **If a job has closed since it was picked,** the page says which one and offers to swap it before posting. **(Call)**

## 6. How it picks the six jobs

**A job is suitable when all of these are true:**
- it's live, labelled Sponsorship offered, shown on the site (advertised in the last 3 months) and on the Telegram channel;
- **its pay is clear:** both ends are stated, the lower is at least £15,000, and the upper is no more than double the lower. This keeps out misread pay, such as a live ad read as "£9,000 to £110,000";
- **its place is a real UK town,** not "TBC", "Various" or just "England";
- **it isn't as-and-when or part-time-only work:** no zero-hours jobs, no "bank" shifts, and no jobs that only offer part-time. A job that doesn't state its hours is allowed, because most software ads don't;
- its title is 70 characters or shorter;
- it hasn't been in a post marked as posted.

**From those, it prefers, in this order:**
1. different employers. A second job from the same employer is used only when there aren't enough employers;
2. different towns, unless a place was chosen;
3. titles of 45 characters or fewer, which read best;
4. the newest ads.

**The slides are ordered by starting pay, highest first,** so the strongest job comes first. **(Call)**

## 7. The caption

**Round-up:**

> Looking for a {field} job in the UK and need a visa? All 6 of these ads offer visa sponsorship or welcome people who need it.
>
> 1. {title}, {town}: {pay}
> (and so on to 6)
>
> We found {total} {field} jobs like these. They're on our Telegram channel: tap the link in our bio to join. To find one of these six, search the channel for its title.
>
> Read the full ad before you apply. Only the employer decides who it sponsors.

**Weekly numbers:**

> {n} new UK jobs this week are open to people who need a visa.
>
> {Town} has the most with {n}, then {the next four, with counts}.
>
> We read the ads so you don't have to open hundreds that won't sponsor. The jobs are on our Telegram channel: tap the link in our bio to join.

**Both end with:**
- the credit "Contains public sector information licensed under the Open Government Licence v3.0.", whenever an NHS Jobs or Teaching Vacancies job is included. The licence requires it;
- up to five hashtags that suit the field. Every post has #UKJobs, #VisaSponsorship and #SkilledWorkerVisa.

**"Search the channel for its title" matters:** links in Instagram captions can't be tapped, so this is how someone gets from a slide to the job's apply link. **(Call)**

**The website line,** "Search every job at visasponsorjobsuk.com", is added to both captions once the current site is live (§9).

## 8. For the builder

**Drawing the images**
- Use `ImageResponse` from `next/og`, which is part of Next.js, so nothing new is installed.
- **Tested on 2026-12-15:** it drew the first slide of all three designs correctly, including the shadows, blurred clouds and flag emoji, in 0.1 to 0.8 seconds each.
- **Its limits** (`node_modules/next/dist/docs/01-app/03-api-reference/04-functions/image-response.md`): flexbox only, no CSS grid; fonts as TTF, OTF or WOFF, not WOFF2. Letters inside an SVG picture weren't tested, so draw the Landing town names as normal text on top.
- **Emoji** are fetched from an outside server by default. A post must still work if that fails: store the one emoji used (🇬🇧) as a picture in the project.
- **Fonts:** Atkinson Hyperlegible Next (the site's font) and Familjen Grotesk (Landing). Both are under the SIL Open Font License, so the licence files are kept beside them.
- Keep each slide a plain React component with inline styles that takes its facts as props. Remotion can then reuse them (§10).

**Storing posts**
- Two new tables, following the conventions in `src/db/schema.ts` (`pgTable.withRLS`, text columns with checks):
  - **`social_posts`:** platform (`instagram` only for now), kind, design, field, place, the facts shown, the caption, when it was created and when it was posted (empty until then);
  - **`social_post_jobs`:** the post and its jobs. It's how used jobs are skipped.
- **The facts are copied into the post when the slides are made.** All eight images then always agree, and the post still opens after its jobs are deleted (7 days after closing).
- The founder runs the migration.

**Reading and security**
- Counts and picks are read fresh from the database, not from the public pages' hourly cache.
- The slide images are for admins only and must never be stored in a shared cache.
- `getCurrentUser` uses `'use cache: private'`. Check in the Next.js docs whether an image route may call it; if not, check the role there directly.
- Every action (pick, swap, save the caption, mark as posted) checks for an admin on the server.

**Reuse what exists:** `formatPounds` and `formatPlaces` (`src/lib/jobs/format.ts`), the employer's display name and the 3-month rule (`brand` and `recent` in `src/lib/jobs/queries.ts`), and `normPlace` (`src/lib/uk/normalise.ts`) for comparing town names. The UK place list itself can't decide what's a town: it lacks some, such as Redhill, and includes counties (found while planning, 2026-12-15).

**Tests (written first, on the local Supabase)**
- **Picking:** each rule in §6 has a job that passes and one that fails; different employers come first; used jobs and swapped-out jobs don't come back; a field with five suitable jobs isn't offered.
- **Counts:** the weekly total and town counts, including a job in two towns and the different spellings of London; the "more on our channel" number.
- **Words:** every field and place combination reads correctly, including "an engineering job"; the credit line appears when it must.
- **Access:** a signed-out visitor and a normal user get neither the page, the images nor the actions.
- **Pictures:** every design draws with the longest allowed title, the longest employer name (66 characters on 15 December), the longest place and the largest numbers. A person looks at these images before the work is called done, because a test can't judge overlapping text.

**On a real phone, before it's called done:** the founder saves all eight slides in one go and posts them to Instagram. This can't be proved any other way.

## 9. What the founder needs to do

1. **Put the current site live.** On 15 December, visasponsorjobsuk.com still shows a page from about 5 November. The admin page can be built and tested on the computer before then, but not used from a phone.
2. **Put a Telegram join link in the Instagram bio.** Create a separate invite link in Telegram just for Instagram. Telegram shows how many people joined through each link, which is how to see whether the posts work.
3. **Run the migration** when the build reaches it.

## 10. Later

- **Videos with Remotion,** reusing these designs. It's free for individuals and companies of up to 3 people, including commercial use (checked 2026-12-15, remotion.dev/docs/license). This gets its own design.
- **Other platforms.**
