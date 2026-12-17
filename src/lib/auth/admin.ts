// The admin check for server actions and the slide images, which anyone can call directly, so each
// checks for itself. Unlike getCurrentUser (session.ts) it has no cache directive: these are never
// prerendered, and it isn't known whether 'use cache: private' works in a route handler.
import { createClient } from "@/lib/supabase/server";
import { getRole } from "./profile";

export async function isAdmin(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims(); // verifies the session token's signature
  const id = data?.claims?.sub;
  return !!id && (await getRole(id)) === "admin";
}
