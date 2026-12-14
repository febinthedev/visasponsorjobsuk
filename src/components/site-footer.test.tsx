import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SiteFooter } from "./site-footer";

const html = renderToStaticMarkup(<SiteFooter />);

describe("SiteFooter", () => {
  it("links to the Terms of Service and the Privacy Policy", () => {
    expect(html).toMatch(/<a [^>]*href="\/terms"[^>]*>Terms of Service<\/a>/);
    expect(html).toMatch(/<a [^>]*href="\/privacy"[^>]*>Privacy Policy<\/a>/);
  });

  // Teaching Vacancies' terms ask for a credit wherever its ads appear (blueprint §6, 2026-12-06).
  it("credits Teaching Vacancies as a source", () => {
    expect(html).toContain("careers pages, NHS Jobs and Teaching Vacancies.");
    expect(html).toMatch(/<a [^>]*href="https:\/\/teaching-vacancies\.service\.gov\.uk"[^>]*>Teaching Vacancies<\/a>/);
  });

  it("credits the place names in the wording the ONS asks for", () => {
    expect(html).toContain("Source: Office for National Statistics; contains OS data © Crown copyright and database right 2024");
  });
});
