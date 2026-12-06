import { describe, expect, it } from "vitest";
import { readTeamtailor } from "./teamtailor";
import { fakeFetch, fixture } from "./test-helpers";

const page = (offset: number) => `https://approvalmax.teamtailor.com/jobs.rss?per_page=100&offset=${offset}`;

describe("readTeamtailor (ApprovalMax's real feed, saved 2026-12-05)", () => {
  const fetchFn = () => fakeFetch({ [page(0)]: "teamtailor.rss" });

  it("takes the company name from the feed's title", async () => {
    const board = await readTeamtailor("approvalmax", fetchFn());
    expect(board?.company_name).toBe("ApprovalMax");
    expect(board?.jobs).toHaveLength(3);
  });

  it("maps each job, with its place and country", async () => {
    const jobs = (await readTeamtailor("approvalmax", fetchFn()))!.jobs;
    expect(jobs[0]).toMatchObject({
      external_id: "4b9d433e-c963-409c-8817-eabad8ed476f",
      title: "Director of Product",
      apply_url: "https://approvalmax.teamtailor.com/jobs/8683780-director-of-product",
      locations: ["London, United Kingdom"],
      countries: ["United Kingdom"],
      posted_at: new Date("2026-11-06T15:13:50Z"),
    });
    expect(jobs.map((j) => j.countries)).toEqual([["United Kingdom"], ["Canada"], ["United Kingdom"]]);
  });

  it("reads the ad, which the feed sends escaped", async () => {
    const [job] = (await readTeamtailor("approvalmax", fetchFn()))!.jobs;
    expect(job.description_html).toMatch(/^<h6><span><strong[^>]*>About ApprovalMax:<\/strong>/);
    expect(job.description_text).toContain("ApprovalMax is a B2B SaaS platform");
    expect(job.description_text).not.toMatch(/<[a-z]|&lt;/i);
  });

  // Values seen on 2026-12-05: fully, hybrid, onsite, none.
  it("reads Teamtailor's remote status: fully remote, not remote, or not said", async () => {
    const feed = fixture("teamtailor.rss").replace("<remoteStatus>hybrid</remoteStatus>", "<remoteStatus>none</remoteStatus>").replace("<remoteStatus>fully</remoteStatus>\n      <guid>61f7", "<remoteStatus>onsite</remoteStatus>\n      <guid>61f7");
    const fetchFn = (async () => new Response(feed)) as unknown as typeof fetch;
    const jobs = (await readTeamtailor("approvalmax", fetchFn))!.jobs;
    expect(jobs.map((j) => j.remote)).toEqual([true, null, false]);
  });

  it("reads every page of 100 jobs", async () => {
    const item = (n: number) => `<item><title>Job ${n} &amp; more</title><description></description><link>https://approvalmax.teamtailor.com/jobs/${n}</link><guid>${n}</guid></item>`;
    const feed = (from: number, count: number) => `<rss><channel><title>ApprovalMax</title>${Array.from({ length: count }, (_, i) => item(from + i)).join("")}</channel></rss>`;
    const pages: Record<string, string> = { [page(0)]: feed(0, 100), [page(100)]: feed(100, 1) };
    const fetchFn = (async (url: string) => new Response(pages[url])) as unknown as typeof fetch;
    const jobs = (await readTeamtailor("approvalmax", fetchFn))!.jobs;
    expect(jobs).toHaveLength(101);
    expect(jobs[0].title).toBe("Job 0 & more");
    expect(jobs[100].external_id).toBe("100");
  });

  it("returns null when there's no careers site by that name", async () => {
    expect(await readTeamtailor("approvalmax", fakeFetch({ [page(0)]: 404 }))).toBeNull();
  });

  // Guessed names like "anglicanmissionarycongregationsamcmostonakaamcimmanuelchurchmostoncio" (2026-12-05)
  // can't be web addresses: each part of one is at most 63 characters.
  it("returns null for a name too long to be a web address, without asking", async () => {
    const fetchFn = fakeFetch({});
    expect(await readTeamtailor("a".repeat(64), fetchFn)).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
  });
});
