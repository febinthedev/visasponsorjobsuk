// The tests run only against the local Supabase on this machine, never the live database (design
// docs/superpowers/specs/2026-12-08-local-test-database-design.md). On 2026-12-08 the tests' writes
// to the live database filled its disk and locked live rows.

// The addresses themselves are set in vitest.config.mts (test.env).
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost"]);
const NAMES = ["DATABASE_URL", "DIRECT_DATABASE_URL"] as const;

// Throws unless both addresses point at this machine. The message names the variable but never
// shows its value, which may hold a password.
export function assertLocalDatabase(env: Record<string, string | undefined>): void {
  for (const name of NAMES) {
    const value = env[name];
    let host: string | null = null;
    try {
      host = value ? new URL(value).hostname : null;
    } catch {
      // Not a URL: refused below.
    }
    if (!host || !LOCAL_HOSTS.has(host)) {
      throw new Error(`${name} is not the local Supabase on this machine. The tests only run against the local Supabase (${localDatabaseHint()}).`);
    }
  }
}

export const localDatabaseHint = () => "start it with `supabase start`, then build its tables with `npm run db:local:migrate`";
