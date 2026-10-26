import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getTaxonomy, getViewer, VIDEO_SELECT, type VideoRow } from "@/lib/queries";
import { pct, requiredWatchSeconds, timeAgo } from "@/lib/format";
import type { Review } from "@/lib/types";
import { ApprovedVideo } from "@/components/VideoActions";
import { Player } from "@/components/Player";

export default async function VideoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("videos").select(VIDEO_SELECT).eq("id", id).maybeSingle();
  const video = data as unknown as VideoRow | null;
  if (!video || !video.status) notFound();

  const viewer = await getViewer();
  const { topics, formats } = await getTaxonomy();
  const topic = topics.find((t) => t.slug === video.topic_slug) ?? null;
  const format = formats.find((f) => f.slug === video.format_slug) ?? null;

  const [{ data: review }, myVote, watch, later, minVotes] = await Promise.all([
    supabase.from("reviews").select("*").eq("video_id", id).eq("status", "pending").maybeSingle(),
    viewer ? supabase.rpc("my_vote", { p_video_id: id }) : Promise.resolve({ data: 0 }),
    viewer
      ? supabase.from("watch_progress").select("watched_seconds, eligible").eq("user_id", viewer.id).eq("video_id", id).maybeSingle()
      : Promise.resolve({ data: null }),
    viewer
      ? supabase.from("watch_later").select("video_id").eq("user_id", viewer.id).eq("video_id", id).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("app_config").select("value").eq("key", "decision_min_votes").single(),
  ]);
  const pending = review as Review | null;

  return (
    <div className="mx-auto grid max-w-6xl gap-8 lg:grid-cols-[1fr_300px]">
      <div className="flex flex-col gap-4">
        {video.status === "approved" ? (
          <ApprovedVideo
            videoId={video.id}
            topic={topic}
            channelId={video.channel_id}
            signedIn={!!viewer}
            initialVote={Number(myVote.data ?? 0)}
            initialWatch={{
              watched: Number(watch.data?.watched_seconds ?? 0),
              required: requiredWatchSeconds(video.duration_seconds),
              eligible: watch.data?.eligible ?? false,
            }}
            initialWatchLater={!!later.data}
          />
        ) : (
          <Player videoId={video.id} track={false} />
        )}
        <div>
          <h1 className="text-2xl font-bold leading-tight">{video.title}</h1>
          <Link href={`/c/${video.channel_id}`} className="text-zinc-500 hover:underline">{video.channel?.title}</Link>
        </div>
      </div>

      <aside className="flex flex-col gap-4">
        {video.status === "approved" && (
          <div className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
            {video.curator?.username && (
              <p className="text-sm">
                Spotted by{" "}
                <Link href={`/u/${video.curator.username}`} className="font-semibold text-red-600 hover:underline">@{video.curator.username}</Link>
              </p>
            )}
            {video.reason && <p className="mt-2 text-lg italic leading-snug">“{video.reason}”</p>}
            <div className="mt-4 flex flex-wrap gap-2 text-sm">
              {topic && <Link href={`/t/${topic.slug}`} className="rounded-full bg-zinc-100 px-3 py-1 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700">{topic.name}</Link>}
              {format && <span className="rounded-full bg-zinc-100 px-3 py-1 dark:bg-zinc-800">{format.name}</span>}
            </div>
            <p className="mt-4 text-xs text-zinc-500">
              Rating {pct(video.score_all)} confidence{video.approved_at && ` · approved ${timeAgo(video.approved_at)}`}
            </p>
          </div>
        )}
        {(video.status === "pending" || video.status === "revote") && pending && (
          <div className="rounded-xl bg-red-50 p-4 text-sm dark:bg-red-950/40">
            <p className="font-semibold">{video.status === "revote" ? "Being re-voted" : "Being voted on"}</p>
            <p className="mt-1 text-zinc-600 dark:text-zinc-400">
              {pending.vote_count} of {Number(minVotes.data?.value ?? 25)} votes · {pct(pending.confidence)} confidence. Votes come from random people who follow this topic, so there’s no voting by link.
            </p>
            {pending.reason && <p className="mt-2 italic">“{pending.reason}”</p>}
          </div>
        )}
        {video.status === "rejected" && (
          <div className="rounded-xl bg-zinc-100 p-4 text-sm dark:bg-zinc-900">
            <p className="font-semibold">Not on Peak Tube</p>
            <p className="mt-1 text-zinc-500">Voters didn’t pick this one. It can be resubmitted 90 days after rejection.</p>
          </div>
        )}
        <a href={`https://www.youtube.com/watch?v=${video.id}`} target="_blank" rel="noreferrer" className="text-sm text-zinc-500 hover:underline">
          Open on YouTube ↗
        </a>
      </aside>
    </div>
  );
}
