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

  it("doesn't treat 'not for every role' as a denial when the ad offers sponsorship", () => {
    const ad = "Visa sponsorship: We do sponsor visas! However, we aren't able to successfully sponsor visas for every role and every candidate.";
    expect(readSponsorship(ad).result).toBe("offered");
  });
});
