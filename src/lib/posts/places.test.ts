import { describe, expect, it } from "vitest";
import examples from "./fixtures/examples.json";
import { placeLabel, sameTown, townsOf } from "./places";

describe("real locations", () => {
  it.each(examples.places)("$locations is shown as $label", ({ locations, label }) => {
    expect(placeLabel(locations)).toBe(label);
  });
  it.each(examples.places)("$locations names the towns $towns", ({ locations, towns }) => {
    expect(townsOf(locations)).toEqual(towns);
  });
});

describe("sameTown", () => {
  it("ignores case, hyphens and apostrophes", () => {
    expect(sameTown("King's Lynn", "Kings Lynn")).toBe(true);
    expect(sameTown("Stoke-on-Trent", "Stoke On Trent")).toBe(true);
    expect(sameTown("Newport", "Newport Pagnell")).toBe(false);
  });
});
