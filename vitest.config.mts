import { config } from "dotenv";
import { defineConfig } from "vitest/config";

config({ path: ".env.local", quiet: true });

export default defineConfig({
  resolve: {
    alias: { "@": new URL("./src", import.meta.url).pathname },
  },
  test: {
    environment: "node",
    // One test file at a time: the database tests set aside every matching live row (all posted jobs,
    // every checked job), and files running side by side deadlocked on them (2026-12-08).
    fileParallelism: false,
  },
});
