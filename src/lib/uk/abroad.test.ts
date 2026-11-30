import { describe, expect, it } from "vitest";
import { jobPlacedAbroad, placesIn } from "./abroad";

describe("placesIn", () => {
  it("finds foreign and UK places inside a phrase", () => {
    expect(placesIn("Abu Dhabi and travel regularly within the UAE")).toEqual({ abroad: true, uk: false });
    expect(placesIn("our London office, working with teams in Berlin")).toEqual({ abroad: true, uk: true });
    expect(placesIn("Ireland, the UK or Europe")).toMatchObject({ uk: true });
    expect(placesIn("the U.K.")).toMatchObject({ uk: true });
  });

  it("reads 'us' as a word, and only 'US' or 'USA' as the country", () => {
    expect(placesIn("a team that works with us")).toEqual({ abroad: false, uk: false });
    expect(placesIn("the US")).toMatchObject({ abroad: true });
  });
});

// Real sentences from collected ads (2026-11-30).
describe("jobPlacedAbroad", () => {
  const job = (description_text: string, extra: { title?: string; offices?: string[] } = {}) => ({ title: "Engineer", description_text, ...extra });

  it("catches the Anduril UAE role posted with a London location", () => {
    const text =
      "You will be based in Abu Dhabi and travel regularly within the UAE, mainly to our remote test range.\n- Right to work in the UAE, or able to obtain a UAE residence visa sponsored by Anduril";
    expect(jobPlacedAbroad(job(text, { title: "Flight Test Engineer UAE, Omen" }))).toMatch(/based in Abu Dhabi/);
  });

  it.each([
    "This role is based in our Paris office or remotely in France.",
    "You will be based in Oslo.",
    "Candidates must be based in Germany to be considered.",
    "Applicants must have the right to work in the US.",
  ])("the ad places the job abroad: %s", (text) => {
    expect(jobPlacedAbroad(job(text))).not.toBeNull();
  });

  it.each([
    "We have over 400 people based in Latvia and 119 across our other offices.", // the company, not the job
    "You will be based in Ireland, the UK or Europe.",
    "You will be based in our London office, working with teams in New York.",
    "This role is based in London. You must have the right to work in the UK.",
    "We're a global team with offices in Berlin, Paris and London.", // no job-specific phrase
  ])("keeps UK jobs: %s", (text) => {
    expect(jobPlacedAbroad(job(text))).toBeNull();
  });

  // Real wording from live ads (2026-11-30, founder-approved): a move abroad is part of the job.
  it.each([
    ["- Willingness to relocate to Abu Dhabi", "Senior Software Engineer, Modelling & Simulation"],
    ["An exciting opportunity to relocate to Auckland and work side by side with the team.", "Social & Content Manager"],
    ["Join our team.", "Global Head of People & Culture (relocation to New Zealand)"],
    ["Join our team.", "Digital Planning Manager (relocation to Auckland, New Zealand)"],
  ])("a move abroad places the job abroad: %s / %s", (text, title) => {
    expect(jobPlacedAbroad(job(text, { title }))).toMatch(/relocat/i);
  });

  it.each([
    ["We can help you relocate to London.", "Engineer"],
    ["Relocation support is available.", "Engineer"],
    ["Join our team.", "Engineer (relocation to London, UK)"],
    ["You will be based in our London office. Relocation to Berlin is not required.", "Engineer"],
    // Preply (2026-11-30): London is one of the options in the same sentence.
    ["- You’re fluent in English and ready to work from Barcelona, London, or Kyiv, or open to relocating to join us in Barcelona.", "Talent Acquisition Partner"],
  ])("keeps UK jobs that mention relocating: %s / %s", (text, title) => {
    expect(jobPlacedAbroad(job(text, { title }))).toBeNull();
  });

  it("uses the hiring system's office only with a second sign from the title or ad", () => {
    // Offices alone can be just the head office (Anthropic lists San Francisco on London roles).
    expect(jobPlacedAbroad(job("Join our London team.", { title: "Staff Software Engineer", offices: ["San Francisco, CA"] }))).toBeNull();
    expect(jobPlacedAbroad(job("Join our team.", { title: "Flight Test Engineer UAE", offices: ["Abu Dhabi, UAE (UAE-01)"] }))).toMatch(/office/i);
    expect(jobPlacedAbroad(job("Join our team.", { title: "Flight Test Engineer UAE", offices: ["Abu Dhabi, UAE", "London, UK"] }))).toBeNull();
  });
});
