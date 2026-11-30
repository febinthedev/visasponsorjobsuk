import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");

// Supabase's transaction pooler (port 6543) does not support prepared statements, and stalls when
// several queries are pipelined on one connection (found 2026-11-30: queries hung forever once more
// were in flight than there were connections). max_pipeline: 1 sends one query per connection at a
// time; the rest wait for a free connection.
const client = postgres(url, { prepare: false, max_pipeline: 1 });

export const db = drizzle({ client });
