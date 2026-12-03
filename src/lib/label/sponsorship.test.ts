import { describe, expect, it } from "vitest";
import { readSponsorship } from "./sponsorship";

// Sentences copied from real collected ads (2026-11-28).
describe("readSponsorship", () => {
  it.each([
    "Visa sponsorship: We do sponsor visas!",
    "✅ We can sponsor visas",
    "- Relocation support, including visa sponsorship and allowance",
    "- We offer Visa sponsorship and relocation benefits to hire the best in the world",
    "Visa Sponsorship: Available for the right candidate",
    "- We do sponsor and take over sponsorship of employment visas for this role.",
    "- Support: Full visa sponsorship and private medical insurance.",
  ])("offered: %s", (text) => {
    expect(readSponsorship(text)).toMatchObject({ result: "offered" });
  });

  it.each([
    "We do not sponsor visas.",
    "- UK work permit (we do not sponsor visas).",
    "Unfortunately, we are unable to provide visa sponsorship or support visa applications for this role.",
    "We are unable to sponsor or take over sponsorship of an employment visa at this time.",
    "We can’t offer visa sponsorship, but we review sponsorship role by role, so keep an eye on our careers site.",
    "Applicants must already have the right to work in the UK for the full duration of the programme, without requiring visa sponsorship.",
    "We will not sponsor individuals for employment visas, now or in the future, for this job opening.",
    "Please note this role is subject to a DBS check and you must have the right to work in the UK.",
    "Applicants must have the legal right to work in the UK.",
    "Please note: This role requires an existing right to work in the UK.",
    "Please note this is a UK based role and requires individuals to have the right to work in this location",
    "Right to Work – You’ll need a valid work visa; we’re not able to offer sponsorship at the moment",
  ])("denied: %s", (text) => {
    expect(readSponsorship(text)).toMatchObject({ result: "denied" });
  });

  it.each([
    "Employment is subject to satisfactory right to work checks.",
    "- Planning sponsored VIP events, lunches, dinners, and after-hours activities.",
    "Manage and retain sponsors: Build strong, long-term relationships with an existing portfolio of sponsors.",
    "- Company-sponsored sports teams and fitness events",
    "We are committed to building a diverse, global team and our sponsorship policy is evaluated on a role-by-role basis.",
    "We're already helping thousands of customers — including Anthropic, OpenAI, Google, and Visa — go to market.",
  ])("says nothing either way: %s", (text) => {
    expect(readSponsorship(text)).toEqual({ result: "none", evidence: null });
  });

  // Found 2026-11-30: Anduril's UAE role was labelled Sponsorship offered from this sentence.
  it.each([
    "- Right to work in the UAE, or able to obtain a UAE residence visa sponsored by Anduril",
    "We sponsor H-1B visas for this role.",
    "Visa sponsorship is available for candidates relocating to our Berlin office.",
    "We offer US visa sponsorship and green card support.",
  ])("an offer of a foreign visa isn't UK sponsorship: %s", (text) => {
    expect(readSponsorship(text).result).toBe("none");
  });

  it("an offer that includes the UK still counts", () => {
    expect(readSponsorship("We can sponsor visas in the UK and the US.").result).toBe("offered");
  });

  it("keeps the phrase that decided it, for checking labels", () => {
    expect(readSponsorship("Great team.\nWe do not sponsor visas.\nApply now.")).toEqual({ result: "denied", evidence: "We do not sponsor visas." });
  });

  it("a denial anywhere in the ad wins over an offer (blueprint rule 3)", () => {
    expect(readSponsorship("Relocation support and visa sponsorship.\nYou must have the right to work in the UK.").result).toBe("denied");
  });

  // Found in the 2026-12-01 audit of every Sponsorship offered job: refusals written after the word
  // "sponsor", or too far from it, were read as offers.
  it.each([
    "Please note that visa sponsorship is not available for this position.", // Affirm
    "*Visa sponsorship is NOT available at this time", // FloQast
    "Visa sponsorship / relocation costs will not be provided.", // Systemiq
    "This role requires you to be based in the UK and sponsorship is not available.", // Lead Forensics
    "Lincoln International is not currently hiring individuals for this position who now or in the future require sponsorship for employment visa status.",
    "We are not currently in a position to help candidates relocate to London from outside the country if they require visa sponsorship.", // HelmGuard
    "- Having an existing right to work in the UK", // HelmGuard
    "We cannot sponsor this role.", // Ekimetrics
    "However, we do require you to have a UK work permit.", // Private Equity Insights
    "- Have an UK work permit",
    "- UK, US or EU work permit", // FirstMind
    "- Have a UK working visa, or will obtain one by the start date",
    "We are only able to accept applications from those based in the UK or who have sponsorship to live and work in the UK.", // Jamf
    "We are only able to accept applications for those based in the UK and have sponsorship to live and work in the UK #LI-Hybrid",
    "*Subject to having the right to work in the country of choice", // Zopa
    "We are unable to accept applications from candidates on dependent VISA’s, Student Tier-4 VISA’s, Tier-2 Skilled worker VISA’s, or those holding a post-Study work VISA.", // Frasers Group
  ])("denied (audit 2026-12-01): %s", (text) => {
    expect(readSponsorship(text).result).toBe("denied");
  });

  it("a refusal's 'not' must not reach into brackets: Monzo sponsors for the UK, not Spain", () => {
    expect(readSponsorship("We can sponsor visas for the UK (not Spain).").result).toBe("offered");
  });

  it.each([
    "ControlAI can provide visa assistance for exceptional candidates we hire into the UK, but not the US.",
    "Neo4j can provide visa support for exceptional international applications.",
  ])("offered without the word 'sponsor' (audit 2026-12-01): %s", (text) => {
    expect(readSponsorship(text).result).toBe("offered");
  });

  // People Operations jobs whose work involves visas, and an ad that leaves sponsorship to a talk
  // with the hiring manager (founder 2026-12-01: that says nothing either way).
  it.each([
    "- Partner with the leadership team to coordinate visa and sponsorship processes", // algo1
    "- Familiarity with UK HR compliance and visa sponsorship", // Level Zero Health
    "- Payroll, benefits and visa sponsorship administration", // Lupa Pets
    "- Own work permit, visa and sponsorship casework", // Neko Health
    "- Own visa sponsorship, renewals, and international relocations", // Rogo
    "- Experience supporting UK visa and sponsorship processes, including Skilled Worker sponsor licence requirements.", // algo1
    "Further information on Skilled Worker sponsorship can be found here https://www.gov.uk/skilled-worker-visa/your-job.", // Neudata
    "Candidates who may require visa sponsorship should discuss this with the hiring manager.", // Neudata
    "Should you be shortlisted you will be asked to produce your right to work documents at your interview.", // UWE
    "- Successful candidates will be required to complete Right to Work checks prior to commencing employment.", // Aramark
    "- Unable to sponsor or obtain export licenses for this role.", // Cirrus Logic: export control, not visas
  ])("says nothing either way (audit 2026-12-01): %s", (text) => {
    expect(readSponsorship(text)).toEqual({ result: "none", evidence: null });
  });

  // Wordings the reader got wrong in a test on 2026-12-03 (sentences reworded, not copied from ads).
  it.each([
    "This role isnot eligible for visa sponsorship.", // missing space
    "Visa sponsorship isnot available for this role.",
    "Candidates who need Skilled Worker sponsorship to work in the UK are ineligible for this role.",
    "Visa sponsorship for this role will cease at the end of the year.",
  ])("denied (found 2026-12-03): %s", (text) => {
    expect(readSponsorship(text).result).toBe("denied");
  });

  it.each([
    "Visa sponsorship is only available for certain roles.",
    "Applicants who need Skilled Worker sponsorship should review the Home Office requirements first.",
    "If you need a Certificate of Sponsorship you must declare it on your application form, even if you already have a work permit for another role.",
    "We cannot support GMC sponsorship for doctors joining us.", // registration as a doctor, not a visa
  ])("says nothing either way (found 2026-12-03): %s", (text) => {
    expect(readSponsorship(text)).toEqual({ result: "none", evidence: null });
  });

  it("quotes an answer rather than a question (Tracebit)", () => {
    const ad = "Can you sponsor visas?\nYes, we sponsor Skilled Worker visas for all our engineering roles.";
    expect(readSponsorship(ad)).toEqual({ result: "offered", evidence: "Yes, we sponsor Skilled Worker visas for all our engineering roles." });
  });

  it("doesn't treat 'not for every role' as a denial when the ad offers sponsorship", () => {
    const ad = "Visa sponsorship: We do sponsor visas! However, we aren't able to successfully sponsor visas for every role and every candidate.";
    expect(readSponsorship(ad).result).toBe("offered");
  });
});
