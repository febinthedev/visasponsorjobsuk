import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { slideJob } from "../facts";
import { candidate } from "../fixtures/candidate";
import { DESIGNS, type NumbersFacts, type RoundUpFacts } from "../types";
import { renderSlide } from "./render";

// The longest of everything: title (the limit), employer (the longest on the site), town, pay and quote.
const worst = slideJob(
  candidate({
    title: "Consultant Orthopaedic Surgeon with a special interest in Hip and Knee",
    employer: "Cambridgeshire Community Services and Peterborough NHS Trust (CPFT)",
    locations: ["Newcastle upon Tyne", "Leeds", "York"],
    salary_min: 100_000,
    salary_max: 200_000,
    employment_types: ["full_time", "part_time"],
  }),
);
const roundUp: RoundUpFacts = { kind: "round_up", field: "nursing", place: null, jobs: [worst, worst, worst, worst, worst, worst], total: 12_351, more: 12_345, credit: true };
const numbers: NumbersFacts = {
  kind: "weekly_numbers", total: 12_345, from: "2026-11-28", to: "2026-12-04", credit: true,
  towns: ["London", "Newcastle upon Tyne", "Barrow-in-Furness", "Stoke-on-Trent", "Weston-super-Mare"].map((name, i) => ({ name, n: 1500 - i * 300 })),
};

// Nothing may come from outside while drawing: an emoji or a font that needs fetching fails the test.
// next/og loads its own layout engine from a "data:" address, which isn't the network.
const outside: string[] = [];
const realFetch = globalThis.fetch;
beforeEach(() => {
  outside.length = 0;
  vi.stubGlobal("fetch", (address: string) => {
    if (String(address).startsWith("data:")) return realFetch(address);
    outside.push(String(address));
    return Promise.reject(new Error("no network in this test"));
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  expect(outside).toEqual([]);
});

const size = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)];

describe("renderSlide", () => {
  for (const design of DESIGNS) {
    it(`draws every slide of both posts in ${design}, with the longest words`, { timeout: 60_000 }, async () => {
      for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) expect(size(await renderSlide(roundUp, design, 1, n)), `slide ${n}`).toEqual([1080, 1350]);
      for (const n of [1, 2]) expect(size(await renderSlide(numbers, design, 1, n)), `numbers ${n}`).toEqual([1080, 1350]);
    });
  }

  // With no quote there's nobody to name above it, and some jobs don't say their hours.
  it("draws a job with no short quote and no hours", { timeout: 30_000 }, async () => {
    const plain = slideJob(candidate({ label_reason: "ai_offered", label_evidence: null, employment_types: [] }));
    for (const design of DESIGNS) expect(size(await renderSlide({ ...roundUp, jobs: [plain] }, design, 1, 2)), design).toEqual([1080, 1350]);
  });

  it("draws the same post the same way every time, and another post differently", { timeout: 30_000 }, async () => {
    const first = await renderSlide(roundUp, "landing", 1, 1);
    expect(first.equals(await renderSlide(roundUp, "landing", 1, 1))).toBe(true);
    expect(first.equals(await renderSlide(roundUp, "landing", 2, 1))).toBe(false);
  });

  it("refuses a slide the post doesn't have", async () => {
    await expect(renderSlide(numbers, "chat", 1, 3)).rejects.toThrow("slide 3");
  });
});
