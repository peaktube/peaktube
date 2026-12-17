import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getFeed, getForYou, getTaxonomy, getViewer, VIDEO_SELECT, type VideoRow } from "@/lib/queries";
import { formatDuration } from "@/lib/format";
import { ShareButton } from "@/components/ShareButton";
import { SaveToCollection, type MyCollection } from "@/components/SaveToCollection";
import { pct, requiredWatchSeconds, timeAgo } from "@/lib/format";
import type { Review } from "@/lib/types";
import { ApprovedVideo } from "@/components/VideoActions";
import { Player } from "@/components/Player";

const getVideo = cache(async (id: string) => {
  const supabase = await createClient();
  const { data } = await supabase.from("videos").select(VIDEO_SELECT).eq("id", id).maybeSingle();
  return data as unknown as VideoRow | null;
});

// Link previews in chats and social apps: the thumbnail, title and why it's peak.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const video = await getVideo((await params).id);
  if (!video?.status) return {};
  const description = video.reason ? `“${video.reason}”${video.curator?.username ? ` (spotted by @${video.curator.username})` : ""}` : `${video.channel?.title ?? ""} on Peak Tube`;
  const image = `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`;
  return {
    title: `${video.title} · Peak Tube`,
    description,
    openGraph: { title: video.title, description, images: [{ url: image, width: 480, height: 360 }], type: "video.other" },
    twitter: { card: "summary_large_image", title: video.title, description, images: [image] },
  };
}

// What to watch after this one: your ranked feed, same topic first.
async function getUpNext(video: VideoRow, signedIn: boolean) {
  const supabase = await createClient();
  const pool = signedIn
    ? await getForYou(supabase, { limit: 30 })
    : await getFeed(supabase, { sort: "top", limit: 30 });
  const others = pool.filter((v) => v.id !== video.id);
  const sameTopic = others.filter((v) => v.topic_slug === video.topic_slug).slice(0, 3);
  return [...sameTopic, ...others.filter((v) => !sameTopic.includes(v))].slice(0, 8);
}

export default async function VideoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const { id } = await params;
  const start = Math.max(0, Number((await searchParams).t) || 0);
  const supabase = await createClient();
  const video = await getVideo(id);
  if (!video || !video.status) notFound();

  const viewer = await getViewer();
  const { topics, formats } = await getTaxonomy();
  const topic = topics.find((t) => t.slug === video.topic_slug) ?? null;
  const format = formats.find((f) => f.slug === video.format_slug) ?? null;

  const [myCollections, upNext, { data: review }, myVote, watch, later, minVotes] = await Promise.all([
    viewer && video.status === "approved"
      ? supabase.from("collections").select("id, title, items:collection_items(video_id)").eq("user_id", viewer.id).order("updated_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    video.status === "approved" ? getUpNext(video, !!viewer) : Promise.resolve([] as VideoRow[]),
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
  const collections: MyCollection[] = ((myCollections.data ?? []) as { id: number; title: string; items: { video_id: string }[] }[]).map((c) => ({
    id: c.id,
    title: c.title,
    has: c.items.some((i) => i.video_id === video.id),
  }));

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
            start={start}
            next={upNext[0] && { id: upNext[0].id, title: upNext[0].title }}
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
              {/* A score of 0 means no ongoing votes yet (e.g. hand-seeded videos), not a bad rating. */}
              {[
                Number(video.score_all) > 0 && `Rating ${pct(video.score_all)} confidence`,
                video.approved_at && `Approved ${timeAgo(video.approved_at)}`,
              ].filter(Boolean).join(" · ")}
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
        <div className="flex items-center gap-4">
          <ShareButton path={`/v/${video.id}`} title={video.title} />
          {viewer && video.status === "approved" && <SaveToCollection videoId={video.id} initial={collections} />}
          <a href={`https://www.youtube.com/watch?v=${video.id}`} target="_blank" rel="noreferrer" className="text-sm text-zinc-500 hover:underline">
            Open on YouTube ↗
          </a>
        </div>
        {upNext.length > 0 && (
          <section className="flex flex-col gap-3">
            <h2 className="font-semibold">Up next</h2>
            {upNext.map((v) => (
              <Link key={v.id} href={`/v/${v.id}`} className="group flex gap-3">
                <div className="relative aspect-video w-36 shrink-0 overflow-hidden rounded-lg bg-zinc-200 dark:bg-zinc-800">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {v.thumbnail_url && <img src={v.thumbnail_url} alt="" loading="lazy" className="h-full w-full object-cover" />}
                  <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 text-[11px] font-medium text-white">{formatDuration(v.duration_seconds)}</span>
                </div>
                <div className="min-w-0">
                  <p className="line-clamp-2 text-sm font-semibold leading-snug group-hover:underline">{v.title}</p>
                  <p className="truncate text-xs text-zinc-500">{v.channel?.title}</p>
                </div>
              </Link>
            ))}
          </section>
        )}
      </aside>
    </div>
  );
}
