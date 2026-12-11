import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getContinueWatching, getFeed, getForYou, getViewer, getWatchedIds, parseLength, parseSort } from "@/lib/queries";
import { formatDuration } from "@/lib/format";
import { VideoGrid } from "@/components/VideoCard";
import { ImpressionTracker } from "@/components/ImpressionTracker";
import { LENGTH_OPTIONS, Tabs } from "@/components/Tabs";

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const viewer = await getViewer();
  if (viewer && !viewer.onboarded) redirect("/onboarding");

  // Signed-in people land on the ranked For you feed; Hot/New/Top are still a tab away.
  const forYou = !!viewer && (!params.sort || params.sort === "foryou");
  let sort = parseSort(params.sort, "week");
  const length = parseLength(params.length);
  const supabase = await createClient();
  let videos = forYou
    ? await getForYou(supabase, { length, limit: 100 })
    : await getFeed(supabase, { sort, length, personal: !!viewer, limit: 100 });
  // Nothing voted on this week yet: show the newest instead of an empty Hot tab.
  if (!forYou && !videos.length && !params.sort) {
    sort = "new";
    videos = await getFeed(supabase, { sort, length, personal: !!viewer, limit: 100 });
  }
  const [watched, resume] = viewer
    ? await Promise.all([getWatchedIds(supabase, viewer.id, videos), forYou ? getContinueWatching(supabase, viewer.id) : []])
    : [undefined, []];

  return (
    <div className="flex flex-col gap-6">
      {!viewer && (
        <section className="flex flex-col-reverse items-center gap-6 rounded-2xl bg-gradient-to-br from-sky-50 to-white p-5 sm:flex-row sm:p-8 dark:from-sky-950/40 dark:to-zinc-900">
          <div className="flex-1">
            <h1 className="text-2xl font-black tracking-tight sm:text-4xl">Only the best of YouTube.</h1>
            <p className="mt-2 max-w-2xl text-zinc-700 dark:text-zinc-300">
              Peak Tube is a community-curated list of great videos. People submit what they loved, others watch and vote,
              and only the winners get in. Every video plays in YouTube’s own player, so creators keep their views.
            </p>
            <Link href="/login" className="mt-4 inline-block rounded-full bg-zinc-900 px-5 py-2 font-medium text-white dark:bg-white dark:text-zinc-900">
              Join and pick your topics
            </Link>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.webp" alt="Peak Tube" width={900} height={503} className="w-full max-w-[260px] rounded-xl sm:max-w-sm mix-blend-multiply dark:bg-white dark:mix-blend-normal" />
        </section>
      )}
      {resume.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">Continue watching</h2>
          <div className="no-scrollbar -mx-4 flex gap-4 overflow-x-auto px-4">
            {resume.map(({ video, seconds }) => (
              <Link key={video.id} href={`/v/${video.id}?t=${Math.max(0, Math.floor(seconds) - 5)}`} className="group w-56 shrink-0">
                <div className="relative aspect-video overflow-hidden rounded-xl bg-zinc-200 dark:bg-zinc-800">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {video.thumbnail_url && <img src={video.thumbnail_url} alt="" loading="lazy" className="h-full w-full object-cover" />}
                  <span className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-xs font-medium text-white">
                    {formatDuration(Math.max(0, video.duration_seconds - seconds))} left
                  </span>
                  <div className="absolute inset-x-0 bottom-0 h-1 bg-black/40">
                    <div className="h-full bg-red-600" style={{ width: `${Math.min(100, (seconds / video.duration_seconds) * 100)}%` }} />
                  </div>
                </div>
                <p className="mt-2 line-clamp-2 text-sm font-semibold leading-snug group-hover:underline">{video.title}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">{forYou ? "For you" : viewer ? "Your feed" : sort === "week" ? "Peak this week" : "Fresh picks"}</h2>
        <div className="flex min-w-0 max-w-full flex-wrap gap-2 sm:gap-3">
          <Tabs
            basePath="/"
            param="sort"
            current={forYou ? undefined : sort}
            params={params}
            options={[
              ...(viewer ? [{ value: undefined, label: "For you" }] : []),
              { value: "week", label: "Hot" },
              { value: "new", label: "New" },
              { value: "top", label: "Top" },
            ]}
          />
          <Tabs basePath="/" param="length" current={length} params={params} options={LENGTH_OPTIONS} />
        </div>
      </div>
      {forYou && <ImpressionTracker key={length ?? "any"} />}
      <VideoGrid
        videos={videos}
        watched={watched}
        empty={
          !forYou && sort === "week" ? (
            <>No votes this week yet in your topics. Try <Link className="underline" href="/?sort=top">Top</Link> or <Link className="underline" href="/vote">help vote</Link>.</>
          ) : (
            "No videos match yet."
          )
        }
      />
    </div>
  );
}
