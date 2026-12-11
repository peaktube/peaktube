// Sets a user's password, for people locked out (there is no email reset yet).
// Usage: node --env-file=.env.local scripts/set-password.mjs <username> [password]
// Without a password, a random one is generated and printed.
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const [username, given] = process.argv.slice(2);
if (!username) {
  console.error("Usage: scripts/set-password.mjs <username> [password]");
  process.exit(1);
}
const password = given ?? crypto.randomBytes(9).toString("base64url");

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
});

const { data: profile } = await supabase.from("profiles").select("id").eq("username", username.replace(/^@/, "").toLowerCase()).maybeSingle();
if (!profile) {
  console.error(`No account for @${username}`);
  process.exit(1);
}

const { error } = await supabase.auth.admin.updateUserById(profile.id, { password, email_confirm: true });
if (error) throw error;
console.log(`Password set for @${username}: ${password}`);
