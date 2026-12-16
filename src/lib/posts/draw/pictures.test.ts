import { describe, expect, it } from "vitest";
import { fieldChart } from "./field-chart";
import { landscape } from "./landscape";
import { worker } from "./worker";

const sky = { horizon: 770, sky: ["#0f2f66", "#4c86c0", "#ffd3a6"], haze: "255,221,186", clouds: [] } as const;

describe("landscape", () => {
  it("is the same for the same seed, and different for another", () => {
    expect(landscape({ ...sky, seed: 4 })).toBe(landscape({ ...sky, seed: 4 }));
    expect(landscape({ ...sky, seed: 4 })).not.toBe(landscape({ ...sky, seed: 5 }));
  });
});

describe("fieldChart", () => {
  const towns = [["London", 163], ["Manchester", 51], ["Birmingham", 35], ["Liverpool", 26], ["Norwich", 22]].map(([name, n]) => ({ name: name as string, n: n as number }));
  const chart = fieldChart(towns, 520);

  it("gives each town a field sized by its jobs", () => {
    const land = chart.fields.reduce((sum, f) => sum + f.area, 0);
    const jobs = towns.reduce((sum, t) => sum + t.n, 0);
    for (const f of chart.fields) expect(f.area / land, f.name).toBeCloseTo(f.n / jobs, 3);
    expect(chart.fields.map((f) => f.name)).toEqual(towns.map((t) => t.name));
  });

  it("gives each town room for its label, on the picture and apart from the others", () => {
    // London has had over half of the top five's jobs; this also tries a week when it has under a third.
    const flatter = [30, 20, 18, 17, 15].map((n, i) => ({ ...towns[i], n }));
    for (const week of [towns, flatter]) {
      const boxes = fieldChart(week, 520).fields.map((f) => f.label);
      for (const b of boxes) {
        expect(b.left).toBeGreaterThanOrEqual(0);
        expect(b.left + b.width).toBeLessThanOrEqual(1080);
        expect(b.top).toBeGreaterThanOrEqual(520);
        expect(b.top + b.height).toBeLessThanOrEqual(1350);
        expect(b.width).toBeGreaterThan(150);
        expect(b.height).toBeGreaterThan(60);
      }
      for (const [i, a] of boxes.entries())
        for (const b of boxes.slice(i + 1))
          expect(a.left + a.width <= b.left || b.left + b.width <= a.left || a.top + a.height <= b.top || b.top + b.height <= a.top).toBe(true);
    }
  });
});

describe("worker", () => {
  it("has four different uniforms", () => {
    const drawn = (["scrubs", "hivis", "hoodie", "blazer"] as const).map((uniform) => worker({ uniform, skin: "#8a5536" }));
    expect(new Set(drawn).size).toBe(4);
  });
});
