import Link from "next/link";

// Credits for the public data the site is built on (Open Government Licence v3.0 requires it), and
// links to the site's terms (design 2026-12-13).
const LINK = "rounded-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-muted-foreground">
        <p>Jobs come straight from employers&rsquo; own careers pages, NHS Jobs and Teaching Vacancies. Labels are a guide, not immigration advice.</p>
        <p>
          Contains public sector information licensed under the{" "}
          <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/" className={LINK}>
            Open Government Licence v3.0
          </a>
          : the Home Office register of licensed sponsors, vacancies from{" "}
          <a href="https://www.jobs.nhs.uk" className={LINK}>
            NHS Jobs
          </a>{" "}
          and{" "}
          <a href="https://teaching-vacancies.service.gov.uk" className={LINK}>
            Teaching Vacancies
          </a>
          , and UK place names (Source: Office for National Statistics; contains OS data © Crown copyright and database right 2024).
        </p>
        <p className="flex gap-4">
          <Link href="/terms" className={LINK}>
            Terms of Service
          </Link>
          <Link href="/privacy" className={LINK}>
            Privacy Policy
          </Link>
        </p>
      </div>
    </footer>
  );
}
