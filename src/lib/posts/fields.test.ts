import { describe, expect, it } from "vitest";
import { CATEGORIES } from "@/db/schema";
import { FIELDS, inField, type FieldKey } from "./fields";
import examples from "./fixtures/examples.json";

const PROFESSIONS = ["nursing", "midwives", "therapists", "psychology", "pharmacy", "imaging", "doctors"] as const;
const professionsOf = (title: string) => PROFESSIONS.filter((key) => inField({ title, category: "healthcare" }, key));

describe("healthcare professions, read from real titles", () => {
  for (const [field, titles] of Object.entries(examples.titles)) {
    it.each(titles)(`${field}: %s`, (title) => {
      expect(professionsOf(title)).toEqual(field === "none" ? [] : [field]);
    });
  }
});

describe("inField", () => {
  it("puts every healthcare job in All healthcare too", () => {
    expect(inField({ title: "Staff Nurse", category: "healthcare" }, "healthcare")).toBe(true);
    expect(inField({ title: "Deputy Medical Education Manager", category: "healthcare" }, "healthcare")).toBe(true);
  });

  // A "Doctor" in a software team, or a school nurse filed elsewhere, isn't a hospital job.
  it("needs the healthcare category for a profession, whatever the title says", () => {
    expect(inField({ title: "Staff Nurse", category: "education" }, "nursing")).toBe(false);
    expect(inField({ title: "Staff Nurse", category: null }, "nursing")).toBe(false);
  });

  it("uses the stored category for the other fields", () => {
    expect(inField({ title: "Engineering Lead", category: "engineering" }, "engineering")).toBe(true);
    expect(inField({ title: "Engineering Lead", category: "software_it" }, "engineering")).toBe(false);
  });

  it("puts every job in Any field, including ones with no category", () => {
    expect(inField({ title: "Veterinary Surgeon", category: "other" }, "any")).toBe(true);
    expect(inField({ title: "Veterinary Surgeon", category: null }, "any")).toBe(true);
  });
});

describe("FIELDS", () => {
  it("covers every category except Other, which can't be a post's subject", () => {
    const keys = FIELDS.map((f) => f.key as string);
    for (const c of CATEGORIES) expect(keys.includes(c), c).toBe(c !== "other");
  });

  it("gives each field a name, its people and one of the four uniforms", () => {
    expect(FIELDS).toHaveLength(17);
    for (const f of FIELDS) {
      expect(f.name).not.toBe("");
      expect(["scrubs", "hivis", "hoodie", "blazer"]).toContain(f.uniform);
      expect(f.people, f.key).toBeTruthy();
      if (f.key !== ("any" satisfies FieldKey)) expect(f.word, f.key).toBeTruthy();
    }
  });
});
