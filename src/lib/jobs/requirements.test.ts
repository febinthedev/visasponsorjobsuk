import { describe, expect, it } from "vitest";
import { readRequirements } from "./requirements";

// Wording from live visa-labelled ads (2026-11-30).
describe("readRequirements", () => {
  it("lists the years of experience the labeller read", () => {
    expect(readRequirements("Build things.", 5)).toEqual(["5+ years' experience"]);
    expect(readRequirements("Build things.", 1)).toEqual(["1+ year's experience"]);
  });

  it("names common certificates with their level (2 Sisters' QA Manager)", () => {
    expect(readRequirements("- Excellent communication skills\n- Food Safety Lvl 4\n- HACCP Lvl 3\n- Experience of Internal Auditing", null)).toEqual([
      "Food Safety Level 4",
      "HACCP Level 3",
    ]);
    expect(readRequirements("- Hold a PMP, Prince2, PMI-ACP, or equivalent certification", null)).toEqual(["PMP", "PRINCE2"]);
    expect(readRequirements("- A CIPD qualification or equivalent relevant experience.", null)).toEqual(["CIPD"]);
  });

  it("reads 'ACA, ACCA or CIMA' as one accountancy qualification, not all three", () => {
    expect(readRequirements("- Qualified accountant (ACA, ACMA/CIMA or ACCA)", null)).toEqual(["an accountancy qualification (ACA, ACCA or CIMA)"]);
    expect(readRequirements("- Part qualified accountant (CIMA/ACCA/ACA)", null)).toEqual(["an accountancy qualification (ACA, ACCA or CIMA)"]);
  });

  it("puts experience first, then certificates", () => {
    expect(readRequirements("- HACCP Level 3", 3)).toEqual(["3+ years' experience", "HACCP Level 3"]);
  });

  it.each([
    "- CIPD qualification or equivalent hands-on experience (nice to have)",
    "a related discipline; CFA, ACA, ACCA or comparable professional qualification is advantageous.",
    "- Follow HACCP principles and food safety procedures on the line.", // duties, not certificates
  ])("leaves out certificates the ad doesn't ask for: %s", (text) => {
    expect(readRequirements(text, null)).toEqual([]);
  });

  // Degrees are left out (2026-11-30): ads mention them in founder bios ("his PhD in AI") and in
  // "nice to haves", so a degree reading was wrong too often to show.
  it("doesn't read degrees", () => {
    expect(readRequirements("- A bachelor's degree in Computer Science\n- PhD in Economics", null)).toEqual([]);
  });
});
