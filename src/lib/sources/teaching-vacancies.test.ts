import { describe, expect, it } from "vitest";
import { readTeachingVacancies, teachingVacancyOrganisations } from "./teaching-vacancies";
import { fakeFetch, fixture, fixtureJson } from "./test-helpers";

const FEED = "https://teaching-vacancies.service.gov.uk/api/v1/jobs.json?page=1";
const JOB = "https://teaching-vacancies.service.gov.uk/jobs/unqualified-teacher-hlta-cover-supervisor-middleton-st-mary-s-church-of-england-voluntary-controlled-primary-school";

// Real feed page and job pages (Teaching Vacancies, 2026-12-06), trimmed, contact details removed.
describe("readTeachingVacancies", () => {
  it("takes the school's name and its jobs from the national feed", async () => {
    const board = await readTeachingVacancies("130456", fakeFetch({ [FEED]: "teaching-vacancies.json" }), { summary: true });
    const school = fixtureJson("teaching-vacancies.json").data[1].hiringOrganization.name;
    expect(board?.company_name).toBe(school);
    expect(board?.jobs.map((j) => j.title)).toEqual(["Apprenticeships Recruitment Officer", "Deputy Head Business and AAT"]);
    expect(board?.jobs[0]).toMatchObject({
      external_id: "apprenticeships-recruitment-officer",
      apply_url: "https://teaching-vacancies.service.gov.uk/jobs/apprenticeships-recruitment-officer",
      locations: ["London"],
      countries: ["United Kingdom"],
      remote: null,
    });
  });

  it("has no jobs for a school with nothing on the feed", async () => {
    expect(await readTeachingVacancies("999999", fakeFetch({ [FEED]: "teaching-vacancies.json" }))).toEqual({ company_name: null, jobs: [] });
  });

  it("reads each new ad's key facts from its page, with the school's visa answer", async () => {
    const board = await readTeachingVacancies("108002", fakeFetch({ [FEED]: "teaching-vacancies.json", [JOB]: "teaching-vacancies-job.html" }));
    const text = board!.jobs[0].description_text;
    expect(text).toContain("Visa sponsorship: Visas cannot be sponsored");
    expect(text).toContain("Contract type: Permanent");
    expect(text).toContain("Pay scale: UQT 1-3");
    expect(text).toMatch(/^Working pattern: Full time/m);
    // Key facts only: not the school's details or the rest of the ad.
    expect(text).not.toMatch(/Ofsted|Website|Size:|Key Stage 2/);
  });

  // Every ad carries the same text from Teaching Vacancies itself: "…must be eligible to work in the
  // UK", the visa answer again, and a list of checks that includes "right to work".
  it("leaves out the site's standard text, keeping the school's own words on visas", async () => {
    const own = fixture("teaching-vacancies-job.html").replace("<h2 class=\"govuk-heading-m\">Further information about the job</h2>", "<p>We are unable to sponsor visas for this post.</p>$&");
    const fetchFn = (async (url: string) => new Response(url === JOB ? own : fixture("teaching-vacancies.json"))) as unknown as typeof fetch;
    const lines = (await readTeachingVacancies("108002", fetchFn))!.jobs[0].description_text.split("\n");
    expect(lines).toContain("We are unable to sponsor visas for this post.");
    expect(lines.filter((l) => /cannot be sponsored/.test(l))).toEqual(["Visa sponsorship: Visas cannot be sponsored"]);
    expect(lines.join("\n")).not.toMatch(/eligible to work|^right to work$/m);
  });

  it("keeps the answer of a school that can sponsor, and its pay", async () => {
    const board = await readTeachingVacancies("108002", fakeFetch({ [FEED]: "teaching-vacancies.json", [JOB]: "teaching-vacancies-job-visa.html" }));
    const text = board!.jobs[0].description_text;
    expect(text).toContain("Visa sponsorship: Skilled Worker visas can be sponsored");
    expect(text).toContain("Full time equivalent salary: £34,421 - £41,074 per annum");
  });

  it("doesn't download ads it already has", async () => {
    const known = { external_id: "unqualified-teacher-hlta-cover-supervisor-middleton-st-mary-s-church-of-england-voluntary-controlled-primary-school", title: "Kept" };
    const stored = async () => new Map([[known.external_id, known as never]]);
    const board = await readTeachingVacancies("108002", fakeFetch({ [FEED]: "teaching-vacancies.json" }), { stored });
    expect(board!.jobs.map((j) => j.title)).toEqual(["Kept"]);
  });

  it("fails rather than store an ad whose page it can't read", async () => {
    const fetchFn = fakeFetch({ [FEED]: "teaching-vacancies.json", [JOB]: "lever-page.html" });
    await expect(readTeachingVacancies("108002", fetchFn)).rejects.toThrow(/layout not recognised/);
  });

  it("reads the national feed once for many schools", async () => {
    const fetchFn = fakeFetch({ [FEED]: "teaching-vacancies.json" });
    await readTeachingVacancies("130456", fetchFn, { summary: true });
    await readTeachingVacancies("108002", fetchFn, { summary: true });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("reads every page of the feed", async () => {
    const feed = fixtureJson("teaching-vacancies.json");
    const page = (n: number, data: unknown[]) => JSON.stringify({ ...feed, data, meta: { totalPages: 2, count: 3 } });
    const pages: Record<string, string> = { [FEED]: page(1, feed.data.slice(0, 1)), [FEED.replace("page=1", "page=2")]: page(2, feed.data.slice(1)) };
    const fetchFn = (async (url: string) => new Response(pages[url])) as unknown as typeof fetch;
    expect(await teachingVacancyOrganisations(fetchFn)).toEqual(new Set(["108002", "130456"]));
  });

  // 2026-12-07: "Reading local authority" had no identifier, so its null board name failed to save
  // and stopped the night's discovery run. Councils' own register names differ anyway.
  it("leaves out jobs from an organisation the feed gives no identifier", async () => {
    const feed = fixtureJson("teaching-vacancies.json");
    feed.data[0].hiringOrganization = { ...feed.data[0].hiringOrganization, name: "Reading local authority", identifier: null };
    const fetchFn = (async () => new Response(JSON.stringify(feed))) as unknown as typeof fetch;
    expect(await teachingVacancyOrganisations(fetchFn)).toEqual(new Set(["130456"]));
  });
});

it("the saved job pages hold no personal contact details", () => {
  for (const page of ["teaching-vacancies-job.html", "teaching-vacancies-job-visa.html"]) expect(fixture(page)).not.toMatch(/@[\w-]+\.|Phone number|Email address/);
});
