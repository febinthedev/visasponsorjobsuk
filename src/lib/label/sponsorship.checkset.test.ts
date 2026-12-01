import { describe, expect, it } from "vitest";
import checkset from "./sponsorship.checkset.json";
import { readSponsorship } from "./sponsorship";

// Every live ad read in the 2026-12-01 audits (1,675 ads: all Sponsorship offered, Likely eligible
// and new entrant jobs, every refused job, and every other ad that mentions sponsorship, visas or
// work permits), with the answer a person gave after reading it. Each entry keeps only the ad's
// sentences about sponsorship and the right to work; identical ones are stored once. Any change to
// the sponsorship reader must keep every answer, or the audit verdict must be revisited.
describe("readSponsorship on the audited ads", () => {
  it("gives the audited answer for every ad", () => {
    const wrong = checkset
      .map((c) => ({ ...c, got: readSponsorship(c.text).result }))
      .filter((c) => c.got !== c.expected)
      .map((c) => `${c.ads}: expected ${c.expected}, got ${c.got}\n    ${c.text.replace(/\n/g, "\n    ").slice(0, 400)}`);
    expect(wrong, wrong.join("\n")).toEqual([]);
  });
});
