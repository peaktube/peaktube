import "server-only";
import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createClient as createAnonClient } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "./supabase/server";
import type { FeedSort, LengthFilter, Taxon, UserStats, Video } from "./types";

// Columns embedded on every video list: channel name and credited curator.
export const VIDEO_SELECT = "*, channel:channels(title), curator:profiles!videos_submitted_by_fkey(username)";

export type VideoRow = Video & {
  channel: { title: string } | null;
  curator: { username: string | null } | null;
};

// Topics and formats rarely change, so they're cached across requests for an hour.
export const getTaxonomy = cache(
  unstable_cache(
    async () => {
      const supabase = createAnonClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
        auth: { persistSession: false },
      });
      const [topics, formats] = await Promise.all([
        supabase.from("topics").select("slug, name").order("sort"),
        supabase.from("formats").select("slug, name").order("sort"),
      ]);
      if (topics.error || formats.error) throw topics.error ?? formats.error;
      return { topics: topics.data as Taxon[], formats: formats.data as Taxon[] };
    },
    ["taxonomy"],
    { revalidate: 3600, tags: ["taxonomy"] },
  ),
);

export const getViewer = cache(async () => {
  const supabase = await createClient();
  // Checked locally against the signing keys instead of a round trip to Supabase Auth.
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return null;
  const [{ data: profile }, { data: isAdmin }] = await Promise.all([
    supabase.from("profiles").select("id, username, onboarded").eq("id", userId).single(),
    supabase.rpc("is_admin"),
  ]);
  if (!profile) return null;
  return { ...profile, isAdmin: !!isAdmin } as { id: string; username: string | null; onboarded: boolean; isAdmin: boolean };
});

export async function getFeed(
  supabase: SupabaseClient,
  opts: {
    sort: FeedSort;
    personal?: boolean;
    topic?: string;
    channel?: string;
    length?: LengthFilter;
    limit?: number;
    offset?: number;
  },
) {
  const { data, error } = await supabase
    .rpc("feed", {
      p_sort: opts.sort,
      p_personal: opts.personal ?? false,
      p_topic: opts.topic ?? null,
      p_channel: opts.channel ?? null,
      p_length: opts.length ?? null,
      p_limit: opts.limit ?? 24,
      p_offset: opts.offset ?? 0,
    })
    .select(VIDEO_SELECT);
  if (error) throw error;
  return (data ?? []) as unknown as VideoRow[];
}

// The ranked, personal home feed: see the for_you() function in the migrations for how it scores.
export async function getForYou(supabase: SupabaseClient, opts: { length?: LengthFilter; limit?: number }) {
  const { data, error } = await supabase
    .rpc("for_you", { p_length: opts.length ?? null, p_limit: opts.limit ?? 100 })
    .select(VIDEO_SELECT);
  if (error) throw error;
  return (data ?? []) as unknown as VideoRow[];
}

// Videos the viewer has watched a real chunk of (a minute, or a quarter of a short one).
export async function getWatchedIds(supabase: SupabaseClient, userId: string, videos: VideoRow[]) {
  if (!videos.length) return new Set<string>();
  const { data } = await supabase
    .from("watch_progress")
    .select("video_id, watched_seconds, eligible")
    .eq("user_id", userId)
    .in("video_id", videos.map((v) => v.id));
  const duration = new Map(videos.map((v) => [v.id, v.duration_seconds]));
  return new Set(
    (data ?? [])
      .filter((w) => w.eligible || w.watched_seconds >= Math.min(60, (duration.get(w.video_id) ?? 0) * 0.25))
      .map((w) => w.video_id as string),
  );
}

// Started but not finished, most recent first, with where to pick up.
export async function getContinueWatching(supabase: SupabaseClient, userId: string) {
  const { data } = await supabase
    .from("watch_progress")
    .select(`watched_seconds, last_heartbeat_at, video:videos(${VIDEO_SELECT})`)
    .eq("user_id", userId)
    .gte("watched_seconds", 30)
    .order("last_heartbeat_at", { ascending: false })
    .limit(20);
  return ((data ?? []) as unknown as { watched_seconds: number; video: VideoRow | null }[])
    .filter((r) => r.video?.status === "approved" && r.watched_seconds < r.video.duration_seconds * 0.85)
    .slice(0, 8)
    .map((r) => ({ video: r.video!, seconds: Number(r.watched_seconds) }));
}

export async function getStats(supabase: SupabaseClient, userId: string) {
  const { data } = await supabase.rpc("user_stats", { uid: userId }).single();
  return data as UserStats;
}

export function parseSort(v: string | undefined, fallback: FeedSort): FeedSort {
  return v === "new" || v === "top" || v === "day" || v === "week" || v === "month" ? v : fallback;
}

export function parseLength(v: string | undefined): LengthFilter | undefined {
  return v === "short" || v === "medium" || v === "long" ? v : undefined;
}
