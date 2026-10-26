"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/admin";
import { fetchVideos, parseYouTubeUrl } from "@/lib/youtube";

function done() {
  revalidatePath("/", "layout");
}

export async function approveReview(reviewId: number) {
  const admin = await requireAdmin();
  const { error } = await admin.rpc("approve_review", { p_review_id: reviewId });
  if (error) throw error;
  done();
}

export async function rejectReview(reviewId: number) {
  const admin = await requireAdmin();
  const { error } = await admin.rpc("reject_review", { p_review_id: reviewId, p_expired: false });
  if (error) throw error;
  done();
}

// Takes an approved video off the site without a vote.
export async function removeVideo(videoId: string) {
  const admin = await requireAdmin();
  const { data: pending } = await admin.from("reviews").select("id").eq("video_id", videoId).eq("status", "pending");
  for (const r of pending ?? []) await admin.rpc("reject_review", { p_review_id: r.id, p_expired: true });
  const { error } = await admin
    .from("videos")
    .update({ status: "rejected", rejected_at: new Date().toISOString() })
    .eq("id", videoId);
  if (error) throw error;
  done();
}

export async function setCategory(videoId: string, form: FormData) {
  const admin = await requireAdmin();
  const { error } = await admin
    .from("videos")
    .update({ topic_slug: String(form.get("topic")), format_slug: String(form.get("format")) })
    .eq("id", videoId);
  if (error) throw error;
  done();
}

export type AddState = { error?: string; added?: string };

// Puts a video straight on the site as approved, skipping the vote.
export async function addVideo(_prev: AddState, form: FormData): Promise<AddState> {
  const admin = await requireAdmin();
  const link = parseYouTubeUrl(String(form.get("url") ?? ""));
  const topic = String(form.get("topic") ?? "");
  const format = String(form.get("format") ?? "");
  const reason = String(form.get("reason") ?? "").trim() || null;
  if (!link) return { error: "That doesn’t look like a YouTube video link." };
  if (!topic || !format) return { error: "Pick a topic and a format." };

  let video;
  try {
    [video] = await fetchVideos([link.id]);
  } catch (e) {
    console.error(e);
    return { error: "Couldn’t reach YouTube right now." };
  }
  if (!video) return { error: "Video not found. Is it private or deleted?" };
  if (!video.embeddable) return { error: "Embedding is turned off for this video." };

  await admin.from("channels").upsert({ id: video.channelId, title: video.channelTitle, fetched_at: new Date().toISOString() });
  const { error } = await admin.from("videos").upsert({
    id: video.id,
    channel_id: video.channelId,
    title: video.title,
    description: video.description,
    duration_seconds: video.durationSeconds,
    thumbnail_url: video.thumbnailUrl,
    published_at: video.publishedAt,
    fetched_at: new Date().toISOString(),
    status: "approved",
    topic_slug: topic,
    format_slug: format,
    reason,
    approved_at: new Date().toISOString(),
    rejected_at: null,
  });
  if (error) return { error: error.message };
  done();
  return { added: video.title };
}

export async function updateConfig(key: string, form: FormData) {
  const admin = await requireAdmin();
  const value = Number(form.get("value"));
  if (!Number.isFinite(value)) return;
  const { error } = await admin.from("app_config").update({ value }).eq("key", key);
  if (error) throw error;
  revalidatePath("/admin");
}
