import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getTaxonomy, VIDEO_SELECT, type VideoRow } from "@/lib/queries";
import { VideoGrid } from "@/components/VideoCard";

export const metadata = { title: "Search · Peak Tube" };

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim().slice(0, 100);
  const supabase = await createClient();
  const [{ topics }, results] = await Promise.all([
    getTaxonomy(),
    q.length >= 2
      ? supabase.rpc("search_videos", { p_query: q, p_limit: 48 }).select(VIDEO_SELECT)
      : Promise.resolve({ data: [] }),
  ]);
  const videos = (results.data ?? []) as unknown as VideoRow[];
  const lower = q.toLowerCase();
  const matchingTopics = q.length >= 2 ? topics.filter((t) => t.name.toLowerCase().includes(lower)) : [];

  return (
    <div className="flex flex-col gap-6">
      <form action="/search" className="flex max-w-2xl gap-2">
        <input
          name="q"
          type="search"
          defaultValue={q}
          autoFocus={!q}
          enterKeyHint="search"
          placeholder="Search videos, channels, topics…"
          className="min-w-0 flex-1 rounded-full border border-zinc-300 bg-transparent px-5 py-2.5 dark:border-zinc-700"
        />
        <button className="shrink-0 rounded-full bg-zinc-900 px-5 font-medium text-white dark:bg-white dark:text-zinc-900">Search</button>
      </form>

      {matchingTopics.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {matchingTopics.map((t) => (
            <Link key={t.slug} href={`/t/${t.slug}`} className="rounded-full bg-zinc-100 px-3 py-1 text-sm font-medium hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700">
              Topic: {t.name}
            </Link>
          ))}
        </div>
      )}

      {q.length >= 2 ? (
        <>
          <h1 className="text-xl font-bold">{videos.length ? `Results for “${q}”` : `Nothing on Peak Tube for “${q}” yet`}</h1>
          <VideoGrid
            videos={videos}
            empty={<>Know a great one? <Link href="/submit" className="underline">Submit it</Link>.</>}
          />
        </>
      ) : (
        <div className="flex flex-col gap-3">
          <h1 className="text-xl font-bold">Browse topics</h1>
          <div className="flex flex-wrap gap-2">
            {topics.map((t) => (
              <Link key={t.slug} href={`/t/${t.slug}`} className="rounded-full bg-zinc-100 px-3 py-1 text-sm font-medium hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700">
                {t.name}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
