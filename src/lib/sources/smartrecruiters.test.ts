import { describe, expect, it, vi } from "vitest";
import { readSmartRecruiters } from "./smartrecruiters";
import type { BoardJob } from "./types";

// Made-up ads in the real pages' structure (checked 2026-12-03).
const ROBOTS = "https://www.smartrecruiters.com/robots.txt";
const CAREERS = "https://careers.smartrecruiters.com";
const JOBS = "https://jobs.smartrecruiters.com/acme";

const item = (id: string, title: string, place = "") =>
  `<li class="opening-job job"><a href="${JOBS}/${id}-x" aria-label="${title}" class="link--block details js-job-ad-link"><h4 class="details-title job-title">${title}</h4><p class="details-desc job-desc">${place && `<span class="spl-me-1">${place}</span>`}</p></a></li>`;
const group = (heading: string, items: string, more = "") =>
  `<section data-qty="1" class="openings-section opening opening--grouped js-group"><header><h3 class="opening-title title">${heading}</h3></header><ul>${items}${more}</ul></section>`;
const moreLink = (value: string) =>
  `<li class="js-more-container"><a data-page="0" data-value="${value}" data-type="location" data-more="/Acme/api/more" href="?page=0" class="js-more">Show more jobs</a></li>`;
const careers = (groups: string, pages = 1) =>
  `<html><head><title>Careers at Acme &amp; Co</title></head><body><div class="openings-body js-openings"><div data-groups-pages="${pages}" data-page="0" data-more="/Acme/api/groups" class="js-openings-load">${groups}</div></div></body></html>`;
const ad = (title: string, extra = "") =>
  `<main itemscope itemtype="http://schema.org/JobPosting"><h1 class="job-title" itemprop="title">${title}</h1><spl-job-location formattedAddress="Leeds, UK" workplaceType="on_site"></spl-job-location>
  <li class="job-detail" itemprop="employmentType">Full-time</li><meta itemprop="datePosted" content="2026-11-13T15:52:43.213Z">${extra}
  <div class="job-sections"><div itemprop="description"><section class="job-section" id="st-jobDescription"><h2>Job Description</h2><div><p>Fix pumps. We can sponsor visas.</p></div></section></div></div></main>`;

function site(routes: Record<string, string | number>) {
  const all: Record<string, string | number> = { [ROBOTS]: "User-agent: *\nDisallow: /search/\nDisallow: /Expeditors/*\n", ...routes };
  return vi.fn(async (url: string) => {
    const r = all[url];
    if (r === undefined) throw new Error(`Unexpected request in test: ${url}`);
    return typeof r === "number" ? new Response("", { status: r }) : new Response(r);
  }) as unknown as typeof fetch;
}

describe("readSmartRecruiters", () => {
  it("reads the UK jobs from the employer's public careers pages", async () => {
    const pay = `<div itemprop="baseSalary"><meta itemprop="currency" content="GBP"><meta itemprop="minValue" content="12.71"><meta itemprop="maxValue" content="13.17"><meta itemprop="unitText" content="HOUR"></div>`;
    const board = await readSmartRecruiters(
      "acme",
      site({
        [`${CAREERS}/acme`]: careers(group("Leeds, United Kingdom", item("101", "Pump Engineer")) + group("Paris, France", item("102", "Ingénieur"))),
        [`${JOBS}/101-x`]: ad("Pump Engineer", pay),
      }),
    );
    expect(board?.company_name).toBe("Acme & Co");
    expect(board?.jobs).toHaveLength(1);
    expect(board?.jobs[0]).toMatchObject({
      external_id: "101",
      title: "Pump Engineer",
      apply_url: `${JOBS}/101-x`,
      locations: ["Leeds, United Kingdom"],
      countries: ["United Kingdom"],
      remote: false,
      posted_at: new Date("2026-11-13T15:52:43.213Z"),
      listed_salary: "Salary: £12.71 - £13.17 per hour",
    });
    expect(board?.jobs[0].description_text).toContain("Job type: Full-time");
    expect(board?.jobs[0].description_text).toContain("We can sponsor visas.");
  });

  it("uses each job's own place when the employer groups jobs by department", async () => {
    const board = await readSmartRecruiters(
      "acme",
      site({
        [`${CAREERS}/acme`]: careers(group("Field Ops", item("1", "Fitter", "Cambridge, United Kingdom") + item("2", "Monteur", "Berlin, Germany"))),
        [`${JOBS}/1-x`]: ad("Fitter"),
      }),
    );
    expect(board?.jobs.map((j) => j.locations)).toEqual([["Cambridge, United Kingdom"]]);
  });

  it("doesn't mistake a job type shown in the list for a place (Evelyn Partners)", async () => {
    const fetchFn = site({ [`${CAREERS}/acme`]: careers(group("Leeds, United Kingdom", item("1", "A", "Full-time"))) });
    expect((await readSmartRecruiters("acme", fetchFn, { summary: true }))?.jobs.map((j) => j.locations)).toEqual([["Leeds, United Kingdom"]]);
  });

  it("follows further pages of places, and 'Show more jobs' for UK places only", async () => {
    const board = await readSmartRecruiters(
      "acme",
      site({
        [`${CAREERS}/acme`]: careers(group("Leeds, United Kingdom", item("1", "A"), moreLink("Leeds%2C%20GB")) + group("Paris, France", item("9", "Z"), moreLink("Paris%2C%20FR")), 2),
        [`${CAREERS}/Acme/api/more?type=location&value=Leeds%2C%20GB&page=1`]: item("2", "B"),
        [`${CAREERS}/Acme/api/more?type=location&value=Leeds%2C%20GB&page=2`]: "",
        [`${CAREERS}/Acme/api/groups?page=1`]: group("York, United Kingdom", item("3", "C")),
        [`${JOBS}/1-x`]: ad("A"),
        [`${JOBS}/2-x`]: ad("B"),
        [`${JOBS}/3-x`]: ad("C"),
      }),
    );
    expect(board?.jobs.map((j) => [j.external_id, j.locations[0]])).toEqual([
      ["1", "Leeds, United Kingdom"],
      ["2", "Leeds, United Kingdom"],
      ["3", "York, United Kingdom"],
    ]);
  });

  it("reads jobs listed with nothing but a title (Ayming)", async () => {
    const bare = `<li class="opening-job job"><a href="${JOBS}/7-x" class="js-job-ad-link"><h4 class="details-title">Tax Adviser</h4></a></li>`;
    const board = await readSmartRecruiters("acme", site({ [`${CAREERS}/acme`]: careers(group("Leeds, United Kingdom", bare)) }), { summary: true });
    expect(board?.jobs.map((j) => [j.title, j.locations[0]])).toEqual([["Tax Adviser", "Leeds, United Kingdom"]]);
  });

  it("reads careers pages that list jobs without groups (AbbVie, Lyst)", async () => {
    const row = (id: string, place: string) =>
      `<li class="opening-job job"><a href="${JOBS}/${id}-x" class="js-job-ad-link"><h4 class="details-title">Job ${id}</h4><ul class="job-list"><li class="job-desc">${place}</li><li class="job-desc">Full-time</li></ul></a></li>`;
    const list = `<title>Careers at Acme</title><div class="openings-body js-openings"><section><ul data-page="0" data-more="/Acme/api/more" class="opening-jobs js-openings-load">${row("1", "Leeds, United Kingdom")}${row("2", "Mettawa, IL")}</ul></section></div>`;
    const fetchFn = site({ [`${CAREERS}/acme`]: list, [`${CAREERS}/Acme/api/more?page=1`]: row("3", "York, United Kingdom"), [`${CAREERS}/Acme/api/more?page=2`]: "" });
    const board = await readSmartRecruiters("acme", fetchFn, { summary: true });
    expect(board?.jobs.map((j) => [j.external_id, j.locations[0]])).toEqual([
      ["1", "Leeds, United Kingdom"],
      ["3", "York, United Kingdom"],
    ]);
  });

  it("finds no jobs only when the page says there are none", async () => {
    const empty = (body: string) => site({ [`${CAREERS}/acme`]: `<title>Careers at Acme</title><div class="js-openings">${body}</div>` });
    expect(await readSmartRecruiters("acme", empty(`<p id="st-noOpeningsFound">No job postings are currently available.</p>`))).toEqual({ company_name: "Acme", jobs: [] });
    await expect(readSmartRecruiters("acme", empty("<div>New design</div>"))).rejects.toThrow(/layout/);
  });

  it("doesn't download ads we already have", async () => {
    const old = { external_id: "1", title: "A (stored)" } as BoardJob;
    const fetchFn = site({ [`${CAREERS}/acme`]: careers(group("Leeds, United Kingdom", item("1", "A") + item("2", "B"))), [`${JOBS}/2-x`]: ad("B") });
    const board = await readSmartRecruiters("acme", fetchFn, { stored: async () => new Map([["1", old]]) });
    expect(board?.jobs.map((j) => j.title)).toEqual(["A (stored)", "B"]);
  });

  it("opens no ads for a summary", async () => {
    const board = await readSmartRecruiters("acme", site({ [`${CAREERS}/acme`]: careers(group("Leeds, United Kingdom", item("1", "A"))) }), { summary: true });
    expect(board?.jobs).toMatchObject([{ external_id: "1", title: "A", countries: ["United Kingdom"] }]);
  });

  it("leaves out an ad that was taken down while we were reading", async () => {
    const board = await readSmartRecruiters("acme", site({ [`${CAREERS}/acme`]: careers(group("Leeds, United Kingdom", item("1", "A"))), [`${JOBS}/1-x`]: 404 }));
    expect(board).toEqual({ company_name: "Acme & Co", jobs: [] });
  });

  it("never opens the pages of employers that SmartRecruiters' robots.txt asks readers to skip", async () => {
    const fetchFn = site({});
    expect(await readSmartRecruiters("expeditors", fetchFn)).toBeNull();
    expect(fetchFn).toHaveBeenCalledTimes(1); // robots.txt only
  });

  // An error leaves the board's jobs open; an empty list would close them all.
  it("fails when a group of jobs can't be read, e.g. after a page redesign", async () => {
    const fetchFn = site({ [`${CAREERS}/acme`]: careers(group("Leeds, United Kingdom", "<li>New design</li>")) });
    await expect(readSmartRecruiters("acme", fetchFn)).rejects.toThrow(/layout/);
  });

  it("finds no board for an unknown name or an employer with its own careers site", async () => {
    expect(await readSmartRecruiters("nobody", site({ [`${CAREERS}/nobody`]: "<title>SmartRecruiters Job Search</title>" }))).toBeNull();
    expect(await readSmartRecruiters("wise", site({ [`${CAREERS}/wise`]: "<title>Wise Careers</title>" }))).toBeNull();
  });
});
