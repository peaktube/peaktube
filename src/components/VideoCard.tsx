import Link from "next/link";
import { formatDuration } from "@/lib/format";
import type { VideoRow } from "@/lib/queries";

export function VideoCard({
  video,
  rank,
  watched,
  extra,
}: {
  video: VideoRow;
  rank?: number;
  watched?: boolean;
  extra?: React.ReactNode;
}) {
  return (
    <article data-video-id={video.id} className="group flex flex-col gap-2">
      <Link href={`/v/${video.id}`} className="relative block aspect-video overflow-hidden rounded-xl bg-zinc-200 dark:bg-zinc-800">
        {video.thumbnail_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={video.thumbnail_url}
            alt=""
            className={`h-full w-full object-cover transition group-hover:scale-[1.02] ${watched ? "opacity-60" : ""}`}
            loading="lazy"
          />
        )}
        <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-xs font-medium text-white">
          {formatDuration(video.duration_seconds)}
        </span>
        {watched && (
          <span className="absolute left-2 top-2 rounded-md bg-black/80 px-2 py-0.5 text-xs font-medium text-white">Watched</span>
        )}
        {rank != null && (
          <span className="absolute left-2 top-2 rounded-md bg-red-600 px-2 py-0.5 text-sm font-bold text-white">
            #{rank}
          </span>
        )}
      </Link>
      <div className="flex flex-col gap-0.5">
        <Link href={`/v/${video.id}`} className="line-clamp-2 font-semibold leading-snug hover:underline">
          {video.title}
        </Link>
        <Link href={`/c/${video.channel_id}`} className="text-sm text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200">
          {video.channel?.title}
        </Link>
        {video.curator?.username && (
          <p className="text-xs text-zinc-500">
            Spotted by{" "}
            <Link href={`/u/${video.curator.username}`} className="font-medium text-red-600 hover:underline">
              @{video.curator.username}
            </Link>
          </p>
        )}
        {video.reason && <p className="line-clamp-2 text-sm italic text-zinc-600 dark:text-zinc-400">“{video.reason}”</p>}
        {extra}
      </div>
    </article>
  );
}

export function VideoGrid({
  videos,
  ranked,
  empty,
  watched,
  extra,
}: {
  videos: VideoRow[];
  ranked?: boolean;
  empty?: React.ReactNode;
  watched?: Set<string>;
  // Something under each card, e.g. owner controls.
  extra?: (v: VideoRow) => React.ReactNode;
}) {
  if (!videos.length) {
    return <div className="rounded-xl border border-dashed border-zinc-300 p-10 text-center text-zinc-500 dark:border-zinc-700">{empty ?? "Nothing here yet."}</div>;
  }
  return (
    <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {videos.map((v, i) => (
        <VideoCard key={v.id} video={v} rank={ranked ? i + 1 : undefined} watched={watched?.has(v.id)} extra={extra?.(v)} />
      ))}
    </div>
  );
}
