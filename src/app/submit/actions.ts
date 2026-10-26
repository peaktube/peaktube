"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchVideos, parseYouTubeUrl } from "@/lib/youtube";
import { suggestCategory } from "@/lib/categorize";
import { getTaxonomy } from "@/lib/queries";

export type Preview = {
  id: string;
  title: string;
  channelTitle: string;
  thumbnailUrl: string | null;
  durationSeconds: number;
  suggestedTopic: string | null;
  suggestedFormat: string | null;
};

export async function previewSubmission(url: string): Promise<{ error: string } | { preview: Preview }> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: "Sign in to submit." };

  const link = parseYouTubeUrl(url);
  if (!link) return { error: "That doesn’t look like a YouTube video link." };
  if (link.isShort) return { error: "Shorts aren’t allowed. Peak Tube is for videos over 3 minutes." };

  let video;
  try {
    [video] = await fetchVideos([link.id]);
  } catch (e) {
    console.error(e);
    return { error: "Couldn’t reach YouTube right now. Try again in a minute." };
  }
  if (!video) return { error: "We couldn’t find that video. Is it private or deleted?" };
  if (!video.embeddable) return { error: "The creator has turned off embedding for this video, so it can’t play here." };
  if (video.isLive) return { error: "Live streams can be submitted once they’ve finished." };

  // Cache metadata (service role: clients can't write videos). Status columns are left alone.
  const admin = createAdminClient();
  await admin.from("channels").upsert({ id: video.channelId, title: video.channelTitle, fetched_at: new Date().toISOString() });
  const { error: upsertError } = await admin.from("videos").upsert({
    id: video.id,
    channel_id: video.channelId,
    title: video.title,
    description: video.description,
    duration_seconds: video.durationSeconds,
    thumbnail_url: video.thumbnailUrl,
    published_at: video.publishedAt,
    fetched_at: new Date().toISOString(),
  });
  if (upsertError) return { error: upsertError.message };

  const { data: problem } = await supabase.rpc("submission_problem", { p_video_id: video.id });
  if (problem) return { error: problem as string };

  const { topics, formats } = await getTaxonomy();
  const suggestion = await suggestCategory(video, topics, formats);

  return {
    preview: {
      id: video.id,
      title: video.title,
      channelTitle: video.channelTitle,
      thumbnailUrl: video.thumbnailUrl,
      durationSeconds: video.durationSeconds,
      suggestedTopic: suggestion.topic,
      suggestedFormat: suggestion.format,
    },
  };
}

export async function confirmSubmission(input: {
  videoId: string;
  reason: string;
  topic: string;
  format: string;
}): Promise<{ error?: string }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_video", {
    p_video_id: input.videoId,
    p_reason: input.reason,
    p_topic: input.topic,
    p_format: input.format,
  });
  if (error) return { error: error.message };
  revalidatePath("/submit");
  return {};
}
