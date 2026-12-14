// The shared layout of the Terms of Service and Privacy Policy pages (design 2026-12-13 §4): one
// readable column, a title, the date of the latest version and short sections.
import type { ReactNode } from "react";

export const LINK = "underline underline-offset-4";

// Who runs the site, and the one address for privacy requests and wrong labels (founder, 2026-12-14).
export const SITE_OWNER = "Visa Sponsor Jobs UK";
export function ContactEmail() {
  return (
    <a href="mailto:visasponsorjobsuk@gmail.com" className={LINK}>
      visasponsorjobsuk@gmail.com
    </a>
  );
}

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 pt-10 pb-16">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">Last updated: {updated}</p>
      </header>
      {children}
    </main>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2 leading-relaxed [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}
