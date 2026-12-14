# Terms of Service, Privacy Policy and data credits: build plan

**Date:** 2026-12-14.

**Design:** `docs/superpowers/specs/2026-12-13-terms-privacy-credits-design.md`, approved by the founder on 2026-12-14. Read it first; this plan doesn't repeat its reasons or its wording points.

**Goal.**
- Two short, plain pages: `/terms` and `/privacy`.
- The sign-in page and the footer link to both.
- The footer's data credit is complete.

**Shape of the build.**
- **New pages:** `src/app/terms/page.tsx` and `src/app/privacy/page.tsx`. Both are static server components.
- **Edited:**
  - `src/components/site-footer.tsx`;
  - `src/components/login-form.tsx`, only its last paragraph.
- **New tests,** which render to HTML with `react-dom/server`'s `renderToStaticMarkup`. They need no database:
  - `src/components/site-footer.test.tsx`;
  - `src/components/login-form.test.tsx`;
  - `src/app/legal-pages.test.tsx`.
- **Docs:** the to-do list's three "Before deployment" items.
- **No migration and no new packages.**

**Fixed values, from the design (founder, 2026-12-14):**
- who runs the site: **Visa Sponsor Jobs UK**;
- contact: **visasponsorjobsuk@gmail.com**, shown as a `mailto:` link;
- no ICO registration number, and no solicitor's check.

**Already checked (2026-12-14):**
- **Rendering in Vitest works.** A throwaway probe, now deleted, rendered `SiteFooter` and `LoginForm` in Vitest's Node environment. The sign-in form needs two stand-ins:
  - `vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }))`;
  - `vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }))`.

  Its links are static, so the stand-ins don't affect what's tested.
- **The sign-in cookie** is named `sb-<project-ref>-auth-token`, sometimes split into `.0`, `.1` parts (the `@supabase/ssr` source).
- **Next.js 16 metadata:** a page exports a static `metadata` object (`node_modules/next/dist/docs/01-app/01-getting-started/14-metadata-and-og-images.md`). The layout's title template adds " | VisaSponsorJobsUK".

**Rules for every task:**
- test first;
- the live database is not touched;
- keep both pages basic: each point is a sentence or two (design §2).

## Task 0. Docker (founder)

Open Docker Desktop before Task 6. The full test suite needs the local Supabase; the new tests don't.

## Task 1. Look-ups for the Privacy Policy (Claude)

Read each provider's current docs. Write what was found, with links, in the task notes:
1. **Supabase:** how long its service logs (API and auth) are kept on the Pro plan.
2. **Vercel:** how long its request and runtime logs are kept, and whether that depends on the plan.
3. **Vercel's safeguard** for sending UK personal data to the USA. Look in its data processing terms, for example the UK addendum or the UK extension to the Data Privacy Framework.

**If a period depends on a plan the founder hasn't picked:** the policy says "for a short time, as set by <provider>", with a link to the provider's page. No guessed number. **(Call)**

## Task 2. The failing tests

**`src/components/site-footer.test.tsx`:**
1. Links to `/terms` and `/privacy`.
2. Names Teaching Vacancies, with a link to `https://teaching-vacancies.service.gov.uk`. The first line reads "…careers pages, NHS Jobs and Teaching Vacancies".
3. Contains, exactly: "Source: Office for National Statistics; contains OS data © Crown copyright and database right 2024".

**`src/components/login-form.test.tsx`** (with the two stand-ins above):
1. The Terms of Service link's `href` is `/terms`, and the Privacy Policy link's is `/privacy`.
2. The text reads "By signing in", not "By clicking continue".

**`src/app/legal-pages.test.tsx`:**
1. **Both pages** show "Visa Sponsor Jobs UK", a `mailto:visasponsorjobsuk@gmail.com` link and a "Last updated" date.
2. **The Privacy Policy names everything the site keeps** (design §3):
   - name, email address, profile picture and Google account ID;
   - IP address and browser.

   It also names who handles the data (Google, Supabase, Vercel) and the Information Commissioner's Office.

   This is the design's first anti-goal: a policy that leaves out data the site keeps.
3. **The Terms:**
   - say a label is a guide and can be wrong;
   - say it isn't immigration advice;
   - name England and Wales;
   - link to `/privacy`.

**Check:** every test fails for the right reason:
- the pages don't exist yet (a missing import);
- the footer and the form still have the old links and wording.

## Task 3. Footer and sign-in form

- **Edit `site-footer.tsx`** as design §4.3 says.
  - The new links sit at the end of the footer, in the same small, muted style.
  - Links use the footer's existing link classes.
- **Edit `login-form.tsx`'s last paragraph:**
  - the two links point to `/terms` and `/privacy`, through Next's `Link` or a plain `<a>`, whichever the footer uses;
  - the wording changes to "By signing in" (design §4.4).

**Check:** the footer and form tests pass.

## Task 4. The Privacy Policy page

- **Page and metadata:**
  - create `src/app/privacy/page.tsx`, with `export const metadata = { title: "Privacy Policy", description: … }`;
  - the content is design §4.1, in that order, plus the Telegram line from §3, using Task 1's findings;
  - the "Last updated" date is the day the text is finished.
- **Look:**
  - a single readable column: `mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 pt-10 pb-16`, beside the other pages' `max-w-6xl` wrappers. **(Call)**
  - one `h1`, short `h2` headings and plain paragraphs and lists, styled with the same Tailwind classes the other pages use. The project has no typography plugin.

**Check:** the Privacy Policy tests pass.

## Task 5. The Terms of Service page

Create `src/app/terms/page.tsx` in the same way. The content is design §4.2. The line about deleting an account links to `/privacy`.

**Check:** the Terms tests pass.

## Task 6. Mutation checks, final checks and the handoff

**Mutation checks, each restored afterwards:**
1. Remove "IP address" from the Privacy Policy: test 2 of the pages fails.
2. Put the sign-in form's Terms link back to `#`: test 1 of the form fails.
3. Drop Teaching Vacancies from the footer: test 2 of the footer fails.

**Final checks:**
1. `npm test`: the full suite, with the local Supabase running (Task 0).
2. `npx tsc --noEmit`, `npm run lint` and `npm run build`. The build should list `/terms` and `/privacy` as static pages.
3. `npm run dev`. Fetch `/terms`, `/privacy` and `/auth/login`, and check that each page loads and its links resolve.
4. **The founder looks at the two pages** in the browser.

**Docs:**
- **To-do list:** tick the three "Before deployment" items, each with the date and the design link.
- **Design status:** change it to "built".
- **Task notes:** add the results.

`git status` shows only these files, plus anything already waiting to be committed. The scheduler's Task 7 notes and the to-do tidy from 2026-12-13 are waiting already. Say so in the handoff.

Then give the founder:
```
git add .
git commit -m "Add the Terms of Service and Privacy Policy pages, and complete the footer's data credits"
git push
```

## Task notes

**Task 1 (2026-12-14).**
- **Supabase:** API and auth logs are kept for 7 days on Pro. Free keeps 1 day and Team 28; a Pro project over its log-query allowance drops to 24 hours the next month. Sources: [Logs](https://supabase.com/docs/guides/observability/logs), [Pricing](https://supabase.com/pricing). The policy says "7 days".
- **Vercel:** runtime logs are kept for 1 hour on Hobby, 1 day on Pro, and 30 days with Observability Plus ([Runtime Logs](https://vercel.com/docs/logs/runtime), [Limits](https://vercel.com/docs/limits)). The founder hasn't picked a plan, so the policy says "for a short time, as set by Vercel", with that link.
- **Vercel's safeguard for UK data:**
  - it is certified under the UK Extension to the EU–U.S. Data Privacy Framework ([Security & Compliance](https://vercel.com/docs/security/compliance), [DPF certification](https://vercel.com/changelog/vercel-is-now-certified-under-the-eu-us-data-privacy-framework-dpf));
  - its [Data Processing Addendum](https://vercel.com/legal/dpa) also adds the UK's international data transfer addendum to the standard contractual clauses.

  The policy names both.

**Task 2.** All new tests failed first for the right reason:
- the pages' test file couldn't find `./privacy/page`;
- the footer and form tests found the old `#` links and the "By clicking continue" wording.

**Tasks 3–5.**
- **A shared layout:** `src/components/legal-page.tsx`, holding the column, the title, the "Last updated" line, the sections, the owner's name and the contact link. Both pages use it. **(Call)**
- **Internal links** use Next's `Link`, as the header and other pages do; `Link` renders in the tests too.
- **The footer:** its long link classes moved into one constant.
- **The credit sentence** now ends: "vacancies from NHS Jobs and Teaching Vacancies, and UK place names (Source: Office for National Statistics; contains OS data © Crown copyright and database right 2024)".
- 23/23 new tests pass.

**Task 6.**
- **A test tightened before the mutation checks:** the "what the site keeps" checks read only the policy's "What we keep" section. "IP address" appears four times on the page, so dropping it from that list alone would otherwise have gone unnoticed.
- **Mutation checks, each caught by exactly its test, then restored:**
  - "IP address" dropped from the list;
  - the form's Terms link set back to `#`;
  - Teaching Vacancies dropped from the footer.
- **Type check, lint and build:**
  - `npx tsc --noEmit` and `npm run lint`: exit 0;
  - `npm run build`: exit 0. `/terms` and `/privacy` are prerendered like the other pages. A font warning ("Atkinson Hyperlegible Next") comes from the layout, which wasn't touched.
- **`next dev`:**
  - `/terms`, `/privacy` and `/auth/login` return 200, with the titles "Terms of Service | VisaSponsorJobsUK" and "Privacy Policy | VisaSponsorJobsUK";
  - every `/terms` and `/privacy` link resolves;
  - no errors in the server log.
- **Tests without Docker:** 797 passed. The 6 failures, in `src/db/index.test.ts` and `src/lib/auth/profile.test.ts`, are connection refused at 127.0.0.1, because the local database is off. The full `npm test` waits on Docker.
- **With Docker (2026-12-14):**
  - the full `npm test` passes: 68 files, 886 tests (863 before, plus 23 new);
  - `tsc`, `lint` and `build` re-run: exit 0;
  - a credential scan of the changes finds nothing.
- **The founder looked at the pages:** approved.
