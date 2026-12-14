// The Terms of Service and Privacy Policy pages (design 2026-12-13). React escapes apostrophes in
// the HTML, so the phrases checked here have none.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PrivacyPage from "./privacy/page";
import TermsPage from "./terms/page";

const privacy = renderToStaticMarkup(<PrivacyPage />);
const terms = renderToStaticMarkup(<TermsPage />);

describe.each([
  ["Privacy Policy", privacy],
  ["Terms of Service", terms],
])("%s page", (_page, html) => {
  it("says who runs the site and how to reach them", () => {
    expect(html).toContain("Visa Sponsor Jobs UK");
    expect(html).toContain('href="mailto:visasponsorjobsuk@gmail.com"');
  });

  it("shows when it was last updated", () => {
    expect(html).toMatch(/Last updated: \d{1,2} [A-Z][a-z]+ 20\d\d/);
  });
});

describe("Privacy Policy page", () => {
  // Everything signing in keeps (design §3): a policy that leaves any of it out is the design's first
  // anti-goal. Read from the "What we keep" section only, since later sections repeat some of the words.
  const kept = privacy.split(/<h2[^>]*>/).find((s) => s.startsWith("What we keep")) ?? "";

  it.each(["your name", "email address", "profile picture", "Google account ID", "IP address", "browser"])("says the site keeps %s", (item) => {
    expect(kept).toContain(item);
  });

  it.each(["Google", "Supabase", "Vercel"])("names %s as handling the data", (who) => {
    expect(privacy).toContain(who);
  });

  it("says where to complain", () => {
    expect(privacy).toContain("Information Commissioner");
  });
});

describe("Terms of Service page", () => {
  it("says a label is a guide that can be wrong", () => {
    expect(terms).toContain("a guide");
    expect(terms).toContain("can be wrong");
  });

  it("says the site gives no immigration advice", () => {
    expect(terms).toContain("not immigration advice");
  });

  it("is governed by the law of England and Wales", () => {
    expect(terms).toContain("England and Wales");
  });

  it("links to the Privacy Policy", () => {
    expect(terms).toMatch(/<a [^>]*href="\/privacy"/);
  });
});
