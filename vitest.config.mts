import { defineConfig } from "vitest/config";

// The local Supabase's fixed address (supabase/config.jsonc: db.port). It holds no secret. It's
// written out here, not imported: Vite warns about config files importing the project's TypeScript.
// Both addresses are direct: the local pooler didn't reproduce the live pooler's problems (README).
const LOCAL_DATABASE_URL = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";

export default defineConfig({
  resolve: {
    alias: { "@": new URL("./src", import.meta.url).pathname },
  },
  test: {
    environment: "node",
    // The tests use the local Supabase only (supabase start), never .env.local's live addresses.
    env: { DATABASE_URL: LOCAL_DATABASE_URL, DIRECT_DATABASE_URL: LOCAL_DATABASE_URL },
    // Refuses to run any test file if an address points off this machine.
    setupFiles: ["./src/test/setup.ts"],
    // Warns once, with the start command, when the local Supabase isn't running.
    globalSetup: ["./src/test/global-setup.ts"],
    // One test file at a time: the database tests set up shared rows; one file at a time rules out
    // deadlocks (seen 2026-12-08), and costs little on a local database.
    fileParallelism: false,
  },
});
