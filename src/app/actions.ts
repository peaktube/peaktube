"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  return { supabase, userId: data.user.id };
}

export async function toggleWatchLater(videoId: string) {
  const { supabase, userId } = await requireUser();
  const { data } = await supabase.from("watch_later").select("video_id").eq("user_id", userId).eq("video_id", videoId);
  if (data?.length) {
    await supabase.from("watch_later").delete().eq("user_id", userId).eq("video_id", videoId);
  } else {
    await supabase.from("watch_later").insert({ user_id: userId, video_id: videoId });
  }
  revalidatePath("/watch-later");
  return !data?.length;
}

export async function muteTopic(slug: string) {
  const { supabase, userId } = await requireUser();
  await supabase.from("muted_topics").upsert({ user_id: userId, topic_slug: slug });
  revalidatePath("/", "layout");
}

export async function muteChannel(channelId: string) {
  const { supabase, userId } = await requireUser();
  await supabase.from("muted_channels").upsert({ user_id: userId, channel_id: channelId });
  revalidatePath("/", "layout");
}

export async function unmuteTopic(slug: string) {
  const { supabase, userId } = await requireUser();
  await supabase.from("muted_topics").delete().eq("user_id", userId).eq("topic_slug", slug);
  revalidatePath("/settings");
}

export async function unmuteChannel(channelId: string) {
  const { supabase, userId } = await requireUser();
  await supabase.from("muted_channels").delete().eq("user_id", userId).eq("channel_id", channelId);
  revalidatePath("/settings");
}

export type PrefsState = { error?: string; saved?: boolean };

// Used by onboarding and settings: username, topics and formats.
export async function savePreferences(_prev: PrefsState, form: FormData): Promise<PrefsState> {
  const { supabase, userId } = await requireUser();
  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const topics = form.getAll("topics").map(String);
  const formats = form.getAll("formats").map(String);

  if (!/^[a-z0-9_]{3,20}$/.test(username)) {
    return { error: "Usernames are 3–20 characters: lowercase letters, numbers and underscores." };
  }
  if (!topics.length) return { error: "Pick at least one topic." };
  if (!formats.length) return { error: "Pick at least one format." };

  const { error } = await supabase.from("profiles").update({ username, onboarded: true }).eq("id", userId);
  if (error) {
    return { error: error.code === "23505" ? "That username is taken." : error.message };
  }

  await supabase.from("user_topics").delete().eq("user_id", userId);
  await supabase.from("user_formats").delete().eq("user_id", userId);
  await supabase.from("user_topics").insert(topics.map((topic_slug) => ({ user_id: userId, topic_slug })));
  await supabase.from("user_formats").insert(formats.map((format_slug) => ({ user_id: userId, format_slug })));

  revalidatePath("/", "layout");
  if (form.get("from") === "onboarding") {
    const next = String(form.get("next") ?? "");
    redirect(next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/");
  }
  return { saved: true };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
