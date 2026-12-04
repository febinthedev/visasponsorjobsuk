import { describe, expect, it, vi } from "vitest";
import { nhsEmployerCodes, readNhsJobs } from "./nhs-jobs";
import type { BoardJob } from "./types";

// Made-up ads in the real feed's and pages' structure (checked 2026-12-04).
const FEED = "https://www.jobs.nhs.uk/api/v1/search_xml?limit=100";
const ADS = "https://beta.jobs.nhs.uk/candidate/jobadvert";
const employer = (code: string, page = 1) => `${FEED}&employerCode=${code}&externalOnly=true&page=${page}`;

const vacancy = (ref: string, title: string, place = "Leeds, LS1 3EX") =>
  `<vacancyDetails><id>1</id><reference>${ref}</reference><title>${title}</title><description>Cut short...</description><employer>Leeds &amp; District NHS Trust</employer><type>Permanent</type><salary>£33677.00 to £40996.00</salary><closeDate>2026-12-19</closeDate><postDate>2026-12-01T09:06:17.949682180</postDate><url>${ADS}/${ref}</url><locations><location>${place}</location></locations></vacancyDetails>`;
const feed = (vacancies: string, pages = 1) =>
  `<?xml version='1.0' encoding='UTF-8'?><nhsJobs>${vacancies}<totalPages>${pages}</totalPages><totalResults>1</totalResults></nhsJobs>`;

const NOTICE = `<h3 id="tier-two-sponsorship">Certificate of Sponsorship</h3>
  <p>Applications from job seekers who require current Skilled worker sponsorship to work in the UK are welcome and will be considered alongside all other applications. For further information visit the <a href="#"> UK Visas and Immigration website (Opens in a new tab)</a>.</p>
  <p>From 6 April 2017, skilled worker applicants, applying for entry clearance into the UK, have had to present a criminal record certificate. Guidance can be found here.</p>`;
const details = `<p id="payscheme-type">Agenda for change</p><p id="payscheme-band">Band 5</p>
  <p id="range_salary">
      £33,677 to £40,996 a year
        per annum
  </p><p id="contract_type">Fixed term</p><p id="contract_duration">6 months</p>
  <h3 id="working_pattern_heading" class="x">Working pattern</h3>
  <p>
          Full-time, Part-time
  </p>`;
// The real page repeats its details for phones and computers.
const ad = (summary: string, extra = "") =>
  `<html><body><p>Sign in to see visas</p><main id="maincontent">${details}<p id="job_overview">${summary}</p>${extra}${details}${extra}</main></body></html>`;

function site(routes: Record<string, string | number>) {
  return vi.fn(async (url: string) => {
    const r = routes[url];
    if (r === undefined) throw new Error(`Unexpected request in test: ${url}`);
    return typeof r === "number" ? new Response("", { status: r }) : new Response(r);
  }) as unknown as typeof fetch;
}

describe("readNhsJobs", () => {
  // Founder 2026-12-03: key facts only. The ad itself is thrown away once read.
  it("keeps each ad's key facts and what it says about sponsorship", async () => {
    const board = await readNhsJobs(
      "C9325",
      site({
        [employer("C9325")]: feed(vacancy("C9325-26-1", "Nurse &amp; Midwife")),
        [`${ADS}/C9325-26-1`]: ad("You will run a busy ward. We welcome all. Please check your visa first.", NOTICE),
      }),
    );
    expect(board).toEqual({
      company_name: "Leeds & District NHS Trust",
      jobs: [
        {
          external_id: "C9325-26-1",
          title: "Nurse & Midwife",
          description_html: "",
          description_text: [
            "Reference: C9325-26-1",
            "Agenda for change, Band 5",
            "Salary: £33,677 to £40,996 a year per annum",
            "Fixed term contract, 6 months",
            "Full-time role",
            "Part-time role",
            "Please check your visa first.",
            "Applications from job seekers who require current Skilled worker sponsorship to work in the UK are welcome and will be considered alongside all other applications.",
          ].join("\n"),
          apply_url: `${ADS}/C9325-26-1`,
          locations: ["Leeds"],
          countries: ["United Kingdom"],
          remote: null,
          posted_at: new Date("2026-12-01T09:06:17.949Z"),
        },
      ],
    });
  });

  it("reads every page of an employer's jobs", async () => {
    const board = await readNhsJobs("A1", site({ [employer("A1")]: feed(vacancy("A1-1", "Nurse"), 2), [employer("A1", 2)]: feed(vacancy("A1-2", "Porter"), 2) }), { summary: true });
    expect(board?.jobs.map((j) => j.title)).toEqual(["Nurse", "Porter"]);
  });

  it("downloads only the ads it doesn't have yet", async () => {
    const known = { external_id: "A1-1", title: "Stored" } as BoardJob;
    const fetchFn = site({ [employer("A1")]: feed(vacancy("A1-1", "Nurse") + vacancy("A1-2", "Porter")), [`${ADS}/A1-2`]: ad("Carry things.") });
    const board = await readNhsJobs("A1", fetchFn, { stored: async () => new Map([["A1-1", known]]) });
    expect(board?.jobs.map((j) => j.title)).toEqual(["Stored", "Porter"]);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("leaves out an ad taken down while we read", async () => {
    const board = await readNhsJobs("A1", site({ [employer("A1")]: feed(vacancy("A1-1", "Nurse")), [`${ADS}/A1-1`]: 404 }));
    expect(board?.jobs).toEqual([]);
  });

  // An employer between vacancies: its stored jobs close, and it's read again next time.
  it("returns no jobs for an employer without any", async () => {
    expect(await readNhsJobs("A1", site({ [employer("A1")]: "<nhsJobs><totalPages>0</totalPages><totalResults>0</totalResults></nhsJobs>" }))).toEqual({ company_name: null, jobs: [] });
  });

  // "No jobs" would close them all, and an ad read without its facts would be labelled wrongly.
  it("fails on a feed or an ad it doesn't recognise", async () => {
    await expect(readNhsJobs("A1", site({ [employer("A1")]: "<html>Down for maintenance</html>" }))).rejects.toThrow("not recognised");
    await expect(readNhsJobs("A1", site({ [employer("A1")]: feed(vacancy("A1-1", "Nurse")), [`${ADS}/A1-1`]: "<main>New look!</main>" }))).rejects.toThrow("not recognised");
  });
});

describe("nhsEmployerCodes", () => {
  it("lists every employer with a vacancy", async () => {
    const codes = await nhsEmployerCodes(site({ [`${FEED}&page=1`]: feed(vacancy("A1-26-1", "Nurse") + vacancy("A1-26-2", "Porter"), 2), [`${FEED}&page=2`]: feed(vacancy("B2-26-1", "GP"), 2) }));
    expect([...codes]).toEqual(["A1", "B2"]);
  });
});
