import { describe, expect, it } from "vitest";
import { candidate } from "./fixtures/candidate";
import { byPay, choices, nextJob, pickJobs, room } from "./pick";
import type { Candidate } from "./types";

// Job n: its own employer and town unless changed, all posted on the same day.
const TOWNS = ["Leeds", "Derby", "Bath", "York", "Truro", "Hull", "Poole", "Luton", "Crewe", "Exeter", "Oxford", "Wigan"];
const job = (id: number, change: Partial<Candidate> = {}) =>
  candidate({ id, sponsor_id: id, employer: `Employer ${id}`, locations: [TOWNS[id % TOWNS.length]], ...change });
const jobs = (n: number, change: (id: number) => Partial<Candidate> = () => ({})) => Array.from({ length: n }, (_, i) => job(i + 1, change(i + 1)));
const nursing = { field: "nursing", place: null, skip: [] } as const;
const ids = (list: Candidate[]) => list.map((j) => j.id);

describe("pickJobs", () => {
  it("picks six", () => {
    expect(pickJobs(jobs(9), nursing)).toHaveLength(6);
  });

  it("picks only from the field and place asked for", () => {
    const mixed = [...jobs(8), job(20, { title: "Consultant Psychiatrist" }), job(21, { title: "Pharmacist" })];
    expect(ids(pickJobs(mixed, { ...nursing, field: "doctors" }))).toEqual([20]);
    const leeds = [job(1, { locations: ["Leeds"] }), job(2, { locations: ["Bath", "LEEDS"] }), job(3, { locations: ["Leeds Bradford"] })];
    expect(ids(pickJobs(leeds, { ...nursing, place: "Leeds" })).sort()).toEqual([1, 2]);
  });

  it("uses six different employers when they exist", () => {
    // Employer 1 has the five newest jobs.
    const list = jobs(10, (id) => (id <= 5 ? { sponsor_id: 1, posted: new Date("2026-12-16") } : {}));
    const picked = pickJobs(list, nursing);
    expect(new Set(picked.map((j) => j.sponsor_id)).size).toBe(6);
  });

  it("uses an employer twice only when there aren't enough", () => {
    const picked = pickJobs(jobs(9, (id) => ({ sponsor_id: id % 5 })), nursing);
    expect(picked).toHaveLength(6);
    expect(new Set(picked.map((j) => j.sponsor_id)).size).toBe(5);
  });

  it("prefers different towns", () => {
    const list = jobs(10, (id) => (id <= 5 ? { locations: ["London"], posted: new Date("2026-12-16") } : {}));
    expect(pickJobs(list, nursing).filter((j) => j.locations[0] === "London")).toHaveLength(1);
  });

  it("then prefers shorter titles, then newer ads, then the lowest ID", () => {
    const long = `Staff Nurse ${"x".repeat(34)}`; // 46 characters
    const [a, b, c, d] = [job(4, { title: long, posted: new Date("2026-12-16") }), job(3, { posted: new Date("2026-12-10") }), job(2), job(1)];
    expect(ids(pickJobs([a, b, c, d], nursing))).toEqual([1, 2, 3, 4]);
  });

  it("never picks used, skipped or unsuitable jobs", () => {
    const list = [...jobs(6), job(7, { used: true }), job(8, { salary_min: null })];
    expect(ids(pickJobs(list, { ...nursing, skip: [1, 2] })).sort()).toEqual([3, 4, 5, 6]);
  });

  it("gives the same six whatever order the jobs arrive in", () => {
    const list = jobs(12);
    expect(ids(pickJobs([...list].reverse(), nursing))).toEqual(ids(pickJobs(list, nursing)));
  });
});

describe("nextJob", () => {
  it("gives new jobs for swap after swap, then nothing", () => {
    const list = jobs(9);
    let shown = pickJobs(list, nursing);
    const skip: number[] = [];
    for (let i = 0; i < 3; i++) {
      const [out, ...keep] = shown;
      skip.push(out.id);
      const next = nextJob(list, { ...nursing, skip, keep })!;
      expect(skip).not.toContain(next.id);
      expect(ids(keep)).not.toContain(next.id);
      shown = [...keep, next];
    }
    const [out, ...keep] = shown;
    expect(nextJob(list, { ...nursing, skip: [...skip, out.id], keep })).toBeNull();
  });

  it("prefers an employer that isn't already in the post", () => {
    const keep = [job(1)];
    const list = [...keep, job(2, { sponsor_id: 1, posted: new Date("2026-12-16") }), job(3)];
    expect(nextJob(list, { ...nursing, keep })?.id).toBe(3);
  });
});

describe("byPay", () => {
  it("puts the highest starting pay first and leaves the list it was given alone", () => {
    const list = [job(1, { salary_min: 30_000 }), job(2, { salary_min: 50_000 }), job(3, { salary_min: 40_000 })];
    expect(ids(byPay(list))).toEqual([2, 3, 1]);
    expect(ids(list)).toEqual([1, 2, 3]);
  });
});

describe("choices", () => {
  const field = (list: Candidate[], key: string) => choices(list).find((c) => c.key === key);

  it("offers a field with six suitable jobs, and says how many it has", () => {
    expect(field(jobs(6), "nursing")).toMatchObject({ n: 6 });
    expect(field(jobs(6), "healthcare")).toMatchObject({ n: 6 });
  });

  it("doesn't offer a field with only five", () => {
    expect(field([...jobs(5), job(6, { used: true })], "nursing")).toBeUndefined();
  });

  it("offers a town with six jobs from three employers", () => {
    const list = jobs(6, (id) => ({ locations: ["Leeds"], sponsor_id: id % 3 }));
    expect(field(list, "nursing")?.towns).toEqual([{ name: "Leeds", n: 6 }]);
  });

  it("doesn't offer a town with six jobs from two employers", () => {
    const list = jobs(6, (id) => ({ locations: ["Leeds"], sponsor_id: id % 2 }));
    expect(field(list, "nursing")?.towns).toEqual([]);
  });

  // "6 jobs in the UK" in any field has no subject, so Any field only works with a town.
  it("offers Any field only when a town qualifies", () => {
    expect(field(jobs(6), "any")).toBeUndefined();
    const leeds = jobs(6, (id) => ({ locations: ["Leeds"], category: id % 2 ? "healthcare" : "other" }));
    expect(field(leeds, "any")?.towns).toEqual([{ name: "Leeds", n: 6 }]);
  });
});

describe("room", () => {
  // Step 2 says how many jobs the post was picked from, and turns Swap off when none are left.
  it("counts the field's suitable jobs, and those a swap could still bring in", () => {
    const list = [...jobs(9), job(10, { salary_max: null }), job(11, { title: "Pharmacist" })];
    expect(room(list, { field: "nursing", place: null, skip: [7], keep: [1, 2, 3, 4, 5, 6] })).toEqual({ pool: 9, spare: 2 });
  });

  it("counts only the chosen town's jobs", () => {
    const list = jobs(9, (id) => ({ locations: [id <= 7 ? "Leeds" : "York"] }));
    expect(room(list, { field: "nursing", place: "Leeds", skip: [], keep: [1, 2, 3, 4, 5, 6] })).toEqual({ pool: 7, spare: 1 });
  });
});
