import { describe, expect, it } from "vitest";
import { readRecruitee } from "./recruitee";
import { fakeFetch, fixtureJson } from "./test-helpers";

const API = "https://famly.recruitee.com/api/offers/";

describe("readRecruitee (Famly's real offers, saved 2026-12-05)", () => {
  const fetchFn = () => fakeFetch({ [API]: "recruitee.json" });

  it("takes the company name from the offers", async () => {
    const board = await readRecruitee("famly", fetchFn());
    expect(board?.company_name).toBe("Famly");
    expect(board?.jobs).toHaveLength(3);
  });

  it("maps each offer, with every place and its country code", async () => {
    const raw = fixtureJson("recruitee.json").offers;
    const jobs = (await readRecruitee("famly", fetchFn()))!.jobs;

    expect(jobs[0].external_id).toBe(String(raw[0].id));
    expect(jobs[0].title).toBe("Senior Enterprise Lead - Key Accounts");
    expect(jobs[0].apply_url).toBe("https://famly.recruitee.com/o/senior-enterprise-lead-key-accounts");
    expect(jobs[0].locations).toEqual(["London, Greater London, United Kingdom", "Leicester, England, United Kingdom"]);
    expect(jobs[0].countries).toEqual(["GB", "GB"]);
    expect(jobs[0].posted_at).toEqual(new Date("2026-12-04T13:48:10Z"));
    expect(jobs.map((j) => j.countries)).toEqual([["GB", "GB"], ["DK"], ["DK", "DE", "GB", "US", "DK"]]);
  });

  it("joins the description and the requirements", async () => {
    const raw = fixtureJson("recruitee.json").offers[0];
    const [job] = (await readRecruitee("famly", fetchFn()))!.jobs;
    expect(job.description_html).toBe(`${raw.description}\n${raw.requirements}`);
    expect(job.description_text).not.toMatch(/<[a-z]/i);
  });

  it("reads Recruitee's remote flag: remote, on site, or not said", async () => {
    const raw = fixtureJson("recruitee.json");
    raw.offers[1] = { ...raw.offers[1], remote: false, hybrid: false, on_site: false };
    const fetchFn = (async () => new Response(JSON.stringify(raw))) as unknown as typeof fetch;
    const jobs = (await readRecruitee("famly", fetchFn))!.jobs;
    expect(jobs.map((j) => j.remote)).toEqual([false, null, true]);
  });

  // Shape from a real Recruitee offer (Pret a Manger, 2026-12-05): amounts are text.
  it("keeps the salary Recruitee stores apart from the ad, in pounds only", async () => {
    const raw = fixtureJson("recruitee.json");
    raw.offers[0].salary = { min: "27000", max: "28000", period: "year", currency: "GBP" };
    raw.offers[1].salary = { min: "12.31", max: null, period: "hour", currency: "EUR" };
    const fetchFn = (async () => new Response(JSON.stringify(raw))) as unknown as typeof fetch;
    const jobs = (await readRecruitee("famly", fetchFn))!.jobs;
    expect(jobs.map((j) => j.listed_salary)).toEqual(["Salary: £27,000 - £28,000 per year", null, null]);
  });

  it("has no company name when the site has no offers", async () => {
    const fetchFn = (async () => new Response(JSON.stringify({ offers: [] }))) as unknown as typeof fetch;
    expect(await readRecruitee("famly", fetchFn)).toEqual({ company_name: null, jobs: [] });
  });

  it("returns null when there's no careers site by that name", async () => {
    expect(await readRecruitee("famly", fakeFetch({ [API]: 404 }))).toBeNull();
  });

  // Seen 2026-12-06 (1daysooner, skepp): the employer has switched its public feed off.
  it("returns null when the employer has switched off Recruitee's public API", async () => {
    const fetchFn = (async () => new Response('{"error":"Public API disabled"}', { status: 403 })) as unknown as typeof fetch;
    expect(await readRecruitee("famly", fetchFn)).toBeNull();
  });

  it("still fails on any other refusal", async () => {
    const fetchFn = (async () => new Response('{"error":"Forbidden"}', { status: 403 })) as unknown as typeof fetch;
    await expect(readRecruitee("famly", fetchFn)).rejects.toThrow(/403/);
  });

  // Seen 2026-12-06: blog.recruitee.com/api/offers/ redirects to the web page recruitee.com/blog.
  it("returns null when the name sends you to one of Recruitee's own web pages", async () => {
    const page = new Response("<!doctype html><html></html>", { headers: { "content-type": "text/html" } });
    Object.defineProperties(page, { redirected: { value: true }, url: { value: "https://recruitee.com/blog" } });
    const fetchFn = (async () => page) as unknown as typeof fetch;
    expect(await readRecruitee("blog", fetchFn)).toBeNull();
  });

  it("returns null for a name too long to be a web address, without asking", async () => {
    const fetchFn = fakeFetch({});
    expect(await readRecruitee("a".repeat(64), fetchFn)).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
