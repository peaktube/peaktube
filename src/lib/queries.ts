import "server-only";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "./supabase/server";
import type { FeedSort, LengthFilter, Taxon, UserStats, Video } from "./types";

// Columns embedded on every video list: channel name and credited curator.
export const VIDEO_SELECT = "*, channel:channels(title), curator:profiles!videos_submitted_by_fkey(username)";

export type VideoRow = Video & {
  channel: { title: string } | null;
  curator: { username: string | null } | null;
};

export const getTaxonomy = cache(async () => {
  const supabase = await createClient();
  const [topics, formats] = await Promise.all([
    supabase.from("topics").select("slug, name").order("sort"),
    supabase.from("formats").select("slug, name").order("sort"),
  ]);
  return { topics: (topics.data ?? []) as Taxon[], formats: (formats.data ?? []) as Taxon[] };
});

export const getViewer = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: profile } = await supabase
    .from("profiles")
    .select("id, username, onboarded")
    .eq("id", data.user.id)
    .single();
  if (!profile) return null;
  const { data: isAdmin } = await supabase.rpc("is_admin");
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
