import { describe, expect, it } from "vitest";
import { readNhsCategory, readNhsSponsorship } from "./nhs";

const NOTICE = "Applications from job seekers who require current Skilled worker sponsorship to work in the UK are welcome and will be considered alongside all other applications.";
const read = (own: string, opts: { title?: string; band?: string; notice?: boolean } = {}) =>
  readNhsSponsorship(opts.title ?? "Staff Nurse", [`Agenda for change, ${opts.band ?? "Band 5"}`, "Permanent", own, opts.notice === false ? "" : NOTICE].filter(Boolean).join("\n"));

// The founder's rules of 2026-12-03, on wording from real ads (read 2026-12-04).
describe("readNhsSponsorship", () => {
  it("takes NHS Jobs' own notice as an offer when the employer adds nothing about sponsorship", () => {
    expect(read("")).toEqual({ result: "offered", evidence: NOTICE, reason: "nhs_notice" });
    expect(read("You will be asked for your right to work documents.")).toMatchObject({ result: "offered" });
    expect(read("", { notice: false })).toEqual({ result: "none", evidence: null });
  });

  it.each([
    "We welcome applications from candidates who require Skilled Worker Visa sponsorship to work in the UK, and these will be considered alongside all other applications.",
    "UKVI Sponsorship: This role is eligible for sponsorship under the Skilled Worker route, as defined by UK Visas and Immigration (UKVI).",
    "This role meets the criteria for Skilled Worker visa sponsorship under current Home Office regulations.",
    "We can offer Tier 2 sponsorship for international candidates who require visa support.",
    "Tier 2 / Skilled Worker Visa Sponsorship Available",
  ])("takes the employer's own clear yes as an offer, and quotes it: %s", (own) => {
    expect(read(own)).toEqual({ result: "offered", evidence: own });
    expect(read(own, { notice: false })).toEqual({ result: "offered", evidence: own });
  });

  it.each([
    "Please note that we are unable to offer visa sponsorship for this position.",
    "Applicants must already have the right to work in the UK without requiring sponsorship.",
    "We are not accepting sponsorships or switch",
  ])("never takes a no as an offer, even with the notice: %s", (own) => {
    expect(read(own).result).not.toBe("offered");
  });

  it.each([
    "This role may be eligible for sponsorship under the UK Visas & Immigration (UKVI) Skilled Worker route.",
    "Please note that this role is unlikely to meet the eligibility requirements for sponsorship under the Skilled Worker visa route.",
    "Please note: If you need sponsorship, please check the requirements for a Certificate of Sponsorship (CoS) on the gov.uk website to see if you're eligible before applying.",
    "Please note: While this role meets the current eligibility criteria for visa sponsorship.\nSponsorship is only available for full-time positions.",
    "For more information about sponsorship for certain roles, please visit - https://www.gov.uk/browse/visas-immigration/work-visas",
    "Wording about a visa we have never seen before.",
  ])("leaves unclear or unseen wording as no offer: %s", (own) => {
    expect(read(own).result).toBe("none");
  });

  it("never takes Agenda for Change Bands 2 to 4 as an offer", () => {
    for (const band of ["Band 2", "Band 3", "Band 4"]) expect(read("", { band })).toEqual({ result: "denied", evidence: band, reason: "nhs_low_band" });
    expect(read("", { title: "Healthcare Assistant (Band 3)", band: "Other" })).toEqual({ result: "denied", evidence: "Band 3", reason: "nhs_low_band" });
    expect(read("", { band: "Band 8a" }).result).toBe("offered");
  });
});

// Real titles that were filed under Business or Other (2026-12-04).
describe("readNhsCategory", () => {
  it.each(["Consultant Cardiologist", "Locum Consultant in Stroke Medicine", "Oral & Maxillofacial Surgeon", "Podiatrist", "Theatre Practitioner - Bank", "Endoscopy HCA", "Health Visitor", "Specialist Biomedical Scientist", "Ward Manager", "Recovery Worker"])(
    "files clinical jobs under healthcare: %s",
    (title) => expect(readNhsCategory(title)).toBe("healthcare"),
  );

  it("leaves other jobs where they'd be anywhere else", () => {
    expect(readNhsCategory("Senior Accountant (Technical)")).toBe("finance");
    expect(readNhsCategory("Senior Data Engineer")).toBe("software_it");
    expect(readNhsCategory("Administrative Assistant")).toBe("business");
    expect(readNhsCategory("Housekeeper")).toBe("other");
  });
});
