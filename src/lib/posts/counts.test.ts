import { describe, expect, it } from "vitest";
import { moreOnChannel, weekly } from "./counts";
import { candidate } from "./fixtures/candidate";

const on = (posted: string, change = {}) => candidate({ posted: new Date(posted), ...change });

describe("weekly", () => {
  // The same London day, just after midnight and just before it, in winter (UTC) and summer (UTC+1).
  it.each([
    ["2026-12-16T00:30:00Z", "2026-12-10T00:00:00Z", "2026-12-09T23:59:00Z"],
    ["2026-12-16T23:30:00Z", "2026-12-10T00:00:00Z", "2026-12-09T23:59:00Z"],
    ["2026-06-15T23:30:00Z", "2026-06-09T23:00:00Z", "2026-06-09T22:59:00Z"], // 00:30 on 16 June in London
    ["2026-06-16T22:30:00Z", "2026-06-09T23:00:00Z", "2026-06-09T22:59:00Z"], // 23:30 on 16 June in London
  ])("at %s, counts a job posted six days ago and not one posted seven days ago", (now, sixDays, sevenDays) => {
    expect(weekly([on(sixDays)], new Date(now)).jobs).toHaveLength(1);
    expect(weekly([on(sevenDays)], new Date(now)).jobs).toHaveLength(0);
  });

  it("gives the first and last day it covers", () => {
    expect(weekly([], new Date("2026-12-16T10:00:00Z"))).toMatchObject({ from: "2026-12-10", to: "2026-12-16" });
    expect(weekly([], new Date("2026-06-15T23:30:00Z"))).toMatchObject({ from: "2026-06-10", to: "2026-06-16" });
  });

  it("leaves out ads dated in the future", () => {
    expect(weekly([on("2026-12-18T00:00:00Z")], new Date("2026-12-16T10:00:00Z")).jobs).toHaveLength(0);
  });

  it("counts a job in two towns once in the total and once in each town", () => {
    const week = weekly([on("2026-12-16T00:00:00Z", { locations: ["Cardiff, London"] })], new Date("2026-12-16T10:00:00Z"));
    expect(week.jobs).toHaveLength(1);
    expect(week.towns).toEqual([{ name: "Cardiff", n: 1 }, { name: "London", n: 1 }]);
  });

  it("joins the spellings of one town, under the commonest", () => {
    const places = ["London, UK", "London, England, United Kingdom", "LONDON", "King's Lynn", "King's Lynn", "Kings Lynn"];
    const week = weekly(places.map((p) => on("2026-12-16T00:00:00Z", { locations: [p] })), new Date("2026-12-16T10:00:00Z"));
    expect(week.towns).toEqual([{ name: "King's Lynn", n: 3 }, { name: "London", n: 3 }]);
  });

  it("puts the towns with the most jobs first, and counts jobs that don't suit a round-up", () => {
    const list = ["Bath", "Leeds", "Leeds"].map((p) => on("2026-12-16T00:00:00Z", { locations: [p], salary_min: null, used: true }));
    expect(weekly(list, new Date("2026-12-16T10:00:00Z")).towns[0]).toEqual({ name: "Leeds", n: 2 });
  });
});

describe("moreOnChannel", () => {
  const six = Array.from({ length: 6 }, (_, i) => candidate({ id: i + 1 }));
  const shown = six.map((j) => j.id);

  it("is 0 when the six shown are all there are", () => {
    expect(moreOnChannel(six, "nursing", null, shown)).toBe(0);
  });

  it("counts every other job in the field and place, even ones that don't suit a slide", () => {
    const extra = [candidate({ id: 7, salary_min: null }), candidate({ id: 8, used: true }), candidate({ id: 9, title: "Pharmacist" }), candidate({ id: 10, locations: ["Leeds"] })];
    expect(moreOnChannel([...six, ...extra], "nursing", null, shown)).toBe(3);
    expect(moreOnChannel([...six, ...extra], "nursing", "Leeds", shown)).toBe(1);
  });
});
