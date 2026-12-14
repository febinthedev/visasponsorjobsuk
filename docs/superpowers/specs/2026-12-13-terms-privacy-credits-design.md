# Terms, Privacy and data credits: design

**Status:** built (2026-12-14), after the founder approved it the same day. Build plan: `docs/superpowers/plans/2026-12-14-terms-privacy-credits.md`.
**Covers:** the three "Before deployment" items in `docs/TODO.md`.

## 1. Why

The site is nearly ready to launch, and three things are missing:
- **The sign-in page's "Terms of Service" and "Privacy Policy" links go nowhere** (`href="#"` in `src/components/login-form.tsx`).
- **UK GDPR requires a privacy notice:** anyone who signs in hands over personal data.
- **The Open Government Licence requires a credit** for the public data the site reuses. The footer's credit is incomplete.

**The founder's main worry is someone applying for a job because of a wrong sponsorship label (Founder, 2026-12-13).** The Terms are built around that risk.

## 2. Goals, non-goals, anti-goals

**Goals:**
- A Terms of Service page at `/terms` and a Privacy Policy page at `/privacy`. Both are in plain English and describe the site as it is at launch.
- **Both stay basic: short pages, not long legal documents (Founder, 2026-12-14).** Each point below is a sentence or two, not a section of its own.
- The sign-in page and the footer link to both pages.
- A complete footer credit for the public data.

**Non-goals (for now):**
- **Premium.** Payment, refund and cancellation terms, and premium's data (education, visa status, Telegram alerts, payments, saved jobs), are added to both pages when premium is built (Founder, 2026-12-13).
- **A delete-account button.** People email the founder to delete their account (Founder, 2026-12-13); a button comes with premium.
- **A "report a wrong label" button** on job pages. The Terms give an email address instead.
- **A cookie banner.** The site sets only the cookies that keep someone signed in, which are strictly necessary (§3).

**Anti-goals: failures even if the pages look finished.**
- A Privacy Policy that leaves out data the site keeps, or describes data it doesn't collect.
- Sweeping disclaimers ("we accept no responsibility for anything"). Under UK consumer law an unfair term doesn't bind a consumer, so it protects nothing and reads badly.
- Text presented as legal advice. Claude drafts the wording; it isn't a solicitor (see §7).
- Promises the site doesn't keep, such as a reply time the founder can't meet.

## 3. Facts the pages rest on (checked 2026-12-13)

**What signing in keeps (read from the code and from live column names and counts only):**
- **From Google:**
  - name, email and profile picture link;
  - their Google account ID.

  Supabase holds these in `auth.users` and `auth.identities`. The site shows the name and picture in the user menu (`src/components/user-menu.tsx`).
- **The picture:** the visitor's browser loads it straight from Google's servers, without a referrer.
- **Each signed-in session (`auth.sessions`):** the IP address and browser (user agent), plus when it started and was last refreshed.
- **Sign-in times:** when the account was created, and when it last signed in.
- **No sign-in history in the database:** `auth.audit_log_entries` holds 0 rows.
- **The site's own profile row (`profiles`):** only the role (user or admin) and dates. Every other column stays empty until premium.
- **Service logs:** Supabase and Vercel keep their own service logs, which include IP addresses, for a limited time. **The builder looks up both periods** in their current docs.

**What the site doesn't do:**
- **No analytics or tracking scripts** (searched 2026-12-13).
- **No CVs or applications:** people apply on the employer's own site.
- **No AI on users:** the AI check reads only employers' ad text, never user data (AI check design, §4), so it makes no decisions about people.
- **No data on Telegram channel followers:** the site's database keeps nothing about the channel's followers. The policy says so in one line, and that Telegram's own policy applies there. **(Call)**

**Who handles the data:**
- **Google:** sign-in.
- **Supabase:** the database, in the EU (Ireland, eu-west-1).
- **Vercel:** will host the site (blueprint §8). It's a US company, so the policy names the transfer and the safeguard Vercel's data processing terms use. **The builder looks this up.**

**Cookies:** only Supabase's sign-in cookies. **The builder confirms their names** in a browser after signing in.

## 4. The pages

Both pages use the site's normal layout (header and footer): a single readable column with headings, and a "Last updated" date at the top. **(Call)** They are static pages, so they need no database.

### 4.1 Privacy Policy (`/privacy`)

Everything in §3 in plain words, in this order:
1. **Who runs the site** and how to contact them: Visa Sponsor Jobs UK, visasponsorjobsuk@gmail.com (§6).
2. **What's kept,** and where it comes from: Google, and the visitor's browser.
3. **Why, and the lawful basis.** **(Call)**
   - The account details are needed to give someone the account they asked for: the contract basis.
   - The session's IP address and browser keep sign-in secure: legitimate interests.
4. **Who handles it,** and where: Google, Supabase (Ireland), and Vercel (USA, with its safeguard).
5. **How long it's kept.** **(Call)**
   - Account details: until the account is deleted.
   - Session details: until sign-out or deletion.
   - The service logs: Supabase's and Vercel's own periods.
6. **People's rights:** access, correction, deletion, restriction, objection and portability.
   - **How to use them:** email the founder.
   - **Deadline:** an answer within one month, as UK GDPR requires.
   - **Deleting an account:** the founder deletes it, and everything linked to it goes with it (`profiles` and the rows that point to it are deleted in a cascade).
7. **Complaints:** the right to complain to the Information Commissioner's Office (ico.org.uk).
8. **Cookies:** only the sign-in cookies, which are strictly necessary, so there's no banner.
9. **Changes:** the policy will change when premium arrives. The date at the top shows the latest version.

### 4.2 Terms of Service (`/terms`)

As agreed with the founder (2026-12-13):
- **Labels are a guide, not a promise.**
  - The site labels each job by reading the employer's ad, with rules and an AI check. A label can be wrong.
  - Only the employer decides whether to sponsor. Confirm with them before relying on a label.
  - For visa questions, use GOV.UK or a regulated immigration adviser.
  - This expands the "a guide, not immigration advice" line already on every job page and in the footer.
- **The jobs belong to the employers.**
  - The site shows key facts and a short quote, and links to the original ad.
  - It can't promise a job is still open, that the ad is accurate, or that the employer still holds its sponsor licence (the register is checked daily).
- **Responsibility.**
  - The founder isn't responsible for decisions people make based on a label, as far as UK law allows.
  - The wording stays fair rather than sweeping (§2 anti-goals).
  - It must not try to exclude what the law doesn't allow to be excluded, such as liability for negligence causing death or injury.
- **Who runs the site:** Visa Sponsor Jobs UK (§6).
- **Reporting a wrong label:** email visasponsorjobsuk@gmail.com.
- **Accounts.**
  - Sign-in is with Google.
  - The founder can close an account that misuses the site.
  - Anyone can ask for their account to be deleted (see the Privacy Policy).
- **Free for now:** paid features will get their own terms when they arrive.
- **Law:** England and Wales.

### 4.3 Footer (`src/components/site-footer.tsx`)

- **The first line:** "Jobs come straight from employers' own careers pages and NHS Jobs" becomes "…careers pages, NHS Jobs and Teaching Vacancies". Teaching Vacancies was added on 2026-12-06, after the footer was written.
- **The licence credit:**
  - add Teaching Vacancies, with a link to its site, alongside NHS Jobs;
  - use the to-do list's exact wording for the place names: "Source: Office for National Statistics; contains OS data © Crown copyright and database right 2024".
- **New links** to Terms of Service and Privacy Policy.

### 4.4 Sign-in page (`src/components/login-form.tsx`)

- The two links point to `/terms` and `/privacy`.
- "By clicking continue" becomes "By signing in", because the button says "Login with Google". **(Call)**

## 5. For the builder

- **Next.js 16:** read the relevant guide in `node_modules/next/dist/docs/` before writing the pages (AGENTS.md). The page metadata follows the existing pages, for example `src/app/profile/page.tsx`.
- **Tests:** there are no React render tests yet; Vitest runs in Node.
  - **Smallest useful check:** the footer and the sign-in form link to `/terms` and `/privacy`.
  - **And:** the footer carries the Teaching Vacancies and ONS/OS credits.
  - The builder picks the means. One option is `react-dom/server`'s `renderToStaticMarkup`, if the sign-in form renders without a live Supabase.
  - `npm run build` proves the two pages build.
- **Noticed, not in scope:** the home page text and the site description (`src/app/page.tsx`, `src/app/layout.tsx`) also name only "careers pages and NHS Jobs". Raise this with the founder rather than changing it.

## 6. The founder's answers (2026-12-14)

- **Who runs the site:** Visa Sponsor Jobs UK.
- **Contact email,** for privacy requests and wrong labels alike: visasponsorjobsuk@gmail.com.
- **Nothing else is needed.** The policy shows no ICO registration number, and there's no solicitor's check before launch.

## 7. Limits

Claude drafts the wording from the facts above and the ICO's published guidance. It isn't legal advice.
