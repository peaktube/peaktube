"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) redirect("/login");
  return { supabase, userId };
}

// Makes a collection, optionally starting it with a video.
export async function createCollection(title: string, videoId?: string): Promise<{ error?: string; id?: number }> {
  const { supabase, userId } = await requireUser();
  const clean = title.trim().slice(0, 80);
  if (clean.length < 2) return { error: "Give it a name (2+ characters)." };
  const { data, error } = await supabase.from("collections").insert({ user_id: userId, title: clean }).select("id").single();
  if (error) return { error: error.message };
  if (videoId) await supabase.from("collection_items").insert({ collection_id: data.id, video_id: videoId });
  revalidatePath("/collections");
  return { id: data.id };
}

// Adds the video if it's not in the collection, removes it if it is. Returns whether it's in now.
export async function toggleInCollection(collectionId: number, videoId: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("collection_items").select("video_id").eq("collection_id", collectionId).eq("video_id", videoId);
  if (data?.length) {
    await supabase.from("collection_items").delete().eq("collection_id", collectionId).eq("video_id", videoId);
  } else {
    await supabase.from("collection_items").insert({ collection_id: collectionId, video_id: videoId });
  }
  revalidatePath(`/collections/${collectionId}`);
  return !data?.length;
}

export async function removeFromCollection(collectionId: number, videoId: string) {
  const { supabase } = await requireUser();
  await supabase.from("collection_items").delete().eq("collection_id", collectionId).eq("video_id", videoId);
  revalidatePath(`/collections/${collectionId}`);
}

export async function updateCollection(collectionId: number, form: FormData) {
  const { supabase } = await requireUser();
  const title = String(form.get("title") ?? "").trim().slice(0, 80);
  const description = String(form.get("description") ?? "").trim().slice(0, 280);
  if (title.length >= 2) await supabase.from("collections").update({ title, description, updated_at: new Date().toISOString() }).eq("id", collectionId);
  revalidatePath(`/collections/${collectionId}`);
}

export async function deleteCollection(collectionId: number) {
  const { supabase } = await requireUser();
  await supabase.from("collections").delete().eq("id", collectionId);
  revalidatePath("/collections");
  redirect("/collections");
}
