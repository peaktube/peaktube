"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export type AuthState = { error?: string; saved?: boolean };

// Accounts are username + password. Supabase Auth needs an email, so new accounts get a
// private placeholder one that nobody ever sees; older accounts keep their real email.
// Sign-in looks the account up by username, so renaming a username never breaks it.
function placeholderEmail() {
  return `${crypto.randomUUID()}@users.peaktube.invalid`;
}

async function emailForUsername(username: string) {
  const admin = createAdminClient();
  const { data: profile } = await admin.from("profiles").select("id").eq("username", username).maybeSingle();
  if (!profile) return null;
  const { data } = await admin.auth.admin.getUserById(profile.id);
  return data.user?.email ?? null;
}

export async function signUp(_prev: AuthState, form: FormData): Promise<AuthState> {
  const username = String(form.get("username") ?? "").trim().replace(/^@/, "").toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return { error: "Usernames are 3–20 letters, numbers or underscores." };
  if (password.length < 8) return { error: "Use at least 8 characters for your password." };

  const admin = createAdminClient();
  const { data: taken } = await admin.from("profiles").select("id").eq("username", username).maybeSingle();
  if (taken) return { error: "That username is taken." };

  const email = placeholderEmail();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) return { error: error.message };
  const { error: nameError } = await admin.from("profiles").update({ username }).eq("id", data.user.id);
  if (nameError) {
    await admin.auth.admin.deleteUser(data.user.id);
    return { error: nameError.code === "23505" ? "That username is taken." : nameError.message };
  }

  const supabase = await createClient();
  const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
  if (signInError) return { error: signInError.message };
  const next = safeNext(form.get("next"));
  redirect(next === "/" ? "/onboarding" : `/onboarding?next=${encodeURIComponent(next)}`);
}

// Only same-site paths, so the login page can't be used to bounce people elsewhere.
function safeNext(next: FormDataEntryValue | null) {
  const path = String(next ?? "");
  return path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/\\") ? path : "/";
}

export async function signIn(_prev: AuthState, form: FormData): Promise<AuthState> {
  const username = String(form.get("username") ?? "").trim().replace(/^@/, "").toLowerCase();
  const password = String(form.get("password") ?? "");
  const wrong = { error: "Wrong username or password." };
  const email = /^[a-z0-9_]{3,20}$/.test(username) ? await emailForUsername(username) : null;
  if (!email) return wrong;
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return wrong;
  redirect(safeNext(form.get("next")));
}

// For accounts made with the old email link, which have no password yet.
export async function setPassword(_prev: AuthState, form: FormData): Promise<AuthState> {
  const password = String(form.get("password") ?? "");
  if (password.length < 8) return { error: "Use at least 8 characters." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  return { saved: true };
}
