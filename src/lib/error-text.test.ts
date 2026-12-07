import { describe, expect, it } from "vitest";
import { errorText } from "./error-text";

describe("errorText", () => {
  it("gives an error's message", () => {
    expect(errorText(new Error("feed not recognised"))).toBe("feed not recognised");
    expect(errorText("plain text")).toBe("plain text");
  });

  // 2026-12-07: a failed save logged only "Failed query: insert into …", hiding the database's reason.
  it("adds the reason a failed database query carries underneath", () => {
    const cause = Object.assign(new Error('null value in column "board_key" of relation "discovery_checks" violates not-null constraint'), { code: "23502" });
    const err = new Error('Failed query: insert into "discovery_checks" …', { cause });
    expect(errorText(err)).toBe('Failed query: insert into "discovery_checks" … — null value in column "board_key" of relation "discovery_checks" violates not-null constraint (23502)');
  });
});
