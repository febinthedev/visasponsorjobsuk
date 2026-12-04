// Credits for the public data the site is built on (Open Government Licence v3.0 requires it).
export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-8 text-sm text-muted-foreground">
        <p>Jobs come straight from employers&rsquo; own careers pages and NHS Jobs. Labels are a guide, not immigration advice.</p>
        <p>
          Contains public sector information licensed under the{" "}
          <a
            href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/"
            className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            Open Government Licence v3.0
          </a>
          : the Home Office register of licensed sponsors, vacancies from{" "}
          <a href="https://www.jobs.nhs.uk" className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            NHS Jobs
          </a>{" "}
          and the ONS place names.
        </p>
      </div>
    </footer>
  );
}
