import { describe, expect, it } from "vitest";
import { DEFAULT_FILTERS, filtersHref, parseFilters } from "./filters";

describe("parseFilters", () => {
  it("returns the defaults for an empty URL", () => {
    expect(parseFilters({})).toEqual(DEFAULT_FILTERS);
  });

  it("reads every filter from the URL", () => {
    expect(
      parseFilters({ q: "  data engineer ", location: "London", label: ["sponsorship_offered", "open_to_all"], category: "software_it", source: "nhs", salary: "41700", remote: "1", page: "3" }),
    ).toEqual({ q: "data engineer", location: "London", labels: ["sponsorship_offered", "open_to_all"], category: "software_it", source: "nhs", salary: 41700, remote: true, page: 3 });
  });

  it("accepts a single label as a plain string", () => {
    expect(parseFilters({ label: "open_to_all" }).labels).toEqual(["open_to_all"]);
  });

  // Old links to the dropped Likely eligible labels (founder 2026-12-01) are ignored too.
  it("ignores values that aren't allowed, instead of failing", () => {
    expect(parseFilters({ label: ["nope", "likely_eligible", "open_to_all", "open_to_all"], category: "astrology", source: "jobcentre", salary: "lots", page: "-2", remote: "maybe" })).toEqual({
      ...DEFAULT_FILTERS,
      labels: ["open_to_all"],
    });
    expect(parseFilters({ page: "999999" }).page).toBe(500);
    expect(parseFilters({ q: "x".repeat(300) }).q).toHaveLength(100);
  });

  it("knows school jobs, from Teaching Vacancies, as a place jobs are advertised", () => {
    expect(parseFilters({ source: "schools" }).source).toBe("schools");
  });
});

describe("home page default (founder decision 2026-11-30)", () => {
  it("shows only Sponsorship offered jobs when no label is chosen", () => {
    expect(parseFilters({}).labels).toEqual(["sponsorship_offered"]);
    expect(parseFilters({ label: "nope" }).labels).toEqual(["sponsorship_offered"]);
  });

  it("other labels are one filter away, and the default label stays out of the URL", () => {
    expect(parseFilters({ label: "open_to_all" }).labels).toEqual(["open_to_all"]);
    expect(filtersHref(parseFilters({ label: "sponsorship_offered" }))).toBe("/");
    expect(filtersHref({ ...DEFAULT_FILTERS, q: "nurse" })).toBe("/?q=nurse");
  });
});

describe("filtersHref", () => {
  it("builds a link with only the filters that are set", () => {
    expect(filtersHref(DEFAULT_FILTERS)).toBe("/");
    expect(filtersHref({ ...DEFAULT_FILTERS, q: "nurse", labels: ["open_to_all"], salary: 41700 })).toBe("/?q=nurse&label=open_to_all&salary=41700");
  });

  it("keeps the source in the link", () => {
    expect(filtersHref(DEFAULT_FILTERS, { source: "employers" })).toBe("/?source=employers");
  });

  it("goes back to page 1 when a filter changes, but keeps the page when only the page changes", () => {
    const f = { ...DEFAULT_FILTERS, q: "nurse", page: 4 };
    expect(filtersHref(f, { category: "healthcare" })).toBe("/?q=nurse&category=healthcare");
    expect(filtersHref(f, { page: 5 })).toBe("/?q=nurse&page=5");
  });
});
