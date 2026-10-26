import "server-only";
import { notFound } from "next/navigation";
import { createClient } from "./supabase/server";
import { createAdminClient } from "./supabase/admin";

// Returns a service-role client, or 404s for anyone who isn't an admin.
// Every admin action calls this too: server actions are public endpoints.
export async function requireAdmin() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("is_admin");
  if (!data) notFound();
  return createAdminClient();
}
