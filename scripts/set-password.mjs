// Sets a user's password, for people locked out (there is no email reset yet).
// Usage: node --env-file=.env.local scripts/set-password.mjs someone@example.com [password]
// Without a password, a random one is generated and printed.
import crypto from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const [email, given] = process.argv.slice(2);
if (!email) {
  console.error("Usage: scripts/set-password.mjs <email> [password]");
  process.exit(1);
}
const password = given ?? crypto.randomBytes(9).toString("base64url");

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
});

const { data: users, error: listError } = await supabase.auth.admin.listUsers({ perPage: 1000 });
if (listError) throw listError;
const user = users.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
if (!user) {
  console.error(`No account for ${email}`);
  process.exit(1);
}

const { error } = await supabase.auth.admin.updateUserById(user.id, { password, email_confirm: true });
if (error) throw error;
console.log(`Password set for ${email}: ${password}`);
