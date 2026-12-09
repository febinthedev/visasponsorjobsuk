import { describe, expect, it } from "vitest";
import { assertLocalDatabase, localDatabaseHint } from "./local-database";

// The tests must never reach the live database (design 2026-12-08-local-test-database-design.md).
const localUrl = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
const local = { DATABASE_URL: localUrl, DIRECT_DATABASE_URL: localUrl };
// A made-up Supabase pooler address, shaped like the live one.
const pooler = "postgresql://postgres.abcd:pw@aws-0-eu-west-1.pooler.supabase.com:6543/postgres";

describe("assertLocalDatabase", () => {
  it("passes the local Supabase addresses", () => {
    expect(() => assertLocalDatabase(local)).not.toThrow();
  });

  it("passes addresses on localhost", () => {
    const onLocalhost = "postgresql://postgres:postgres@localhost:54322/postgres";
    expect(() => assertLocalDatabase({ DATABASE_URL: onLocalhost, DIRECT_DATABASE_URL: onLocalhost })).not.toThrow();
  });

  it.each(["DATABASE_URL", "DIRECT_DATABASE_URL"] as const)("refuses %s on any other host, naming it without its value", (name) => {
    expect(() => assertLocalDatabase({ ...local, [name]: pooler })).toThrow(name);
    try {
      assertLocalDatabase({ ...local, [name]: pooler });
    } catch (e) {
      const message = (e as Error).message;
      expect(message).not.toContain("pw");
      expect(message).not.toContain("supabase.com");
    }
  });

  it("refuses a missing address", () => {
    expect(() => assertLocalDatabase({ ...local, DIRECT_DATABASE_URL: undefined })).toThrow("DIRECT_DATABASE_URL");
  });

  it("refuses an address that isn't a URL", () => {
    expect(() => assertLocalDatabase({ ...local, DATABASE_URL: "not a url" })).toThrow("DATABASE_URL");
  });

  it("refuses a host that only starts with localhost", () => {
    const lookalike = "postgresql://postgres:postgres@localhost.evil.example:5432/postgres";
    expect(() => assertLocalDatabase({ ...local, DATABASE_URL: lookalike })).toThrow("DATABASE_URL");
  });
});

describe("localDatabaseHint", () => {
  it("says how to start the local Supabase and build its tables", () => {
    expect(localDatabaseHint()).toContain("supabase start");
    expect(localDatabaseHint()).toContain("npm run db:local:migrate");
  });
});
