import { describe, expect, it } from "vitest";
import { SOURCE_SYSTEMS } from "@/db/schema";
import { READERS } from "./index";

describe("READERS", () => {
  // SmartRecruiters was dropped: its robots.txt bars readers like ours (founder 2026-12-03).
  it("has a reader for each hiring system we may read", () => {
    expect(Object.keys(READERS).sort()).toEqual(["ashby", "greenhouse", "lever", "workable"]);
  });

  it("only uses system names the database accepts", () => {
    for (const system of Object.keys(READERS)) expect(SOURCE_SYSTEMS).toContain(system);
  });
});
