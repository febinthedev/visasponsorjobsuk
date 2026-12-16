import { describe, expect, it } from "vitest";
import { fitSize, keepHyphens, linesOf, textWidth } from "./fit";

const badge = { font: "badge-800", width: 820, height: 300, max: 121, min: 45, leading: 0.95 } as const;

describe("textWidth", () => {
  it("measures with the font's own letters", () => {
    expect(textWidth("iiii", "badge-800", 100)).toBeLessThan(textWidth("WWWW", "badge-800", 100) / 2);
    expect(textWidth("Nurse", "badge-800", 100)).toBeCloseTo(textWidth("Nurse", "badge-800", 50) * 2);
    expect(textWidth("Nurse", "badge-800", 100, -0.035)).toBeCloseTo(textWidth("Nurse", "badge-800", 100) - 5 * 3.5);
  });
});

describe("linesOf", () => {
  it("breaks at spaces, hyphens and slashes, as the drawing does", () => {
    const word = textWidth("Psychologist", "badge-800", 60);
    expect(linesOf("Psychologist", { font: "badge-800", size: 60, width: word + 1 })).toBe(1);
    expect(linesOf("Psychologist Psychologist", { font: "badge-800", size: 60, width: word + 1 })).toBe(2);
    expect(linesOf("Counselling/Psychologist", { font: "badge-800", size: 60, width: word * 1.2 })).toBe(2);
  });

  it("keeps a hyphen on the line before it, not at the start of the next", () => {
    const width = textWidth("Registered Nurse", "badge-800", 60) + 5;
    expect(keepHyphens("Registered Nurse - Adult")).toBe("Registered Nurse\u00a0- Adult");
    expect(linesOf("Registered Nurse - Adult", { font: "badge-800", size: 60, width })).toBe(2);
    expect(linesOf("Nurse - Adult", { font: "badge-800", size: 60, width: textWidth("Nurse", "badge-800", 60) + 5 })).toBe(3);
  });

  it("counts the extra lines of a word wider than the space", () => {
    expect(linesOf("OPERATINGDEPARTMENTPRACTITIONER", { font: "badge-800", size: 60, width: 400 })).toBeGreaterThan(2);
  });
});

describe("fitSize", () => {
  it("keeps short text at the biggest size", () => expect(fitSize("Staff Nurse", badge)).toBe(121));

  it("shrinks long text until it fits the height", () => {
    const title = "Consultant Orthopaedic Surgeon with a special interest in Hip and Knee";
    const size = fitSize(title, badge);
    expect(size).toBeLessThan(121);
    expect(size).toBeGreaterThanOrEqual(45);
    expect(linesOf(title, { font: "badge-800", size, width: 820 }) * size * 0.95).toBeLessThanOrEqual(300);
  });

  it("shrinks so that no word is split, when it can", () => {
    const size = fitSize("Otorhinolaryngologist", { ...badge, width: 600 });
    expect(textWidth("Otorhinolaryngologist", "badge-800", size)).toBeLessThanOrEqual(600);
  });

  it("never goes below the smallest readable size", () => expect(fitSize("word ".repeat(200), badge)).toBe(45));
});
