import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getFeed, getTaxonomy, parseLength, parseSort } from "@/lib/queries";
import { VideoGrid } from "@/components/VideoCard";
import { LENGTH_OPTIONS, Tabs } from "@/components/Tabs";

export default async function TopicShelf({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const { topics } = await getTaxonomy();
  const topic = topics.find((t) => t.slug === slug);
  if (!topic) notFound();

  const sort = parseSort(query.sort, "top");
  const length = parseLength(query.length);
  const supabase = await createClient();
  const videos = await getFeed(supabase, { sort, topic: slug, length, limit: 48 });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-black tracking-tight">{topic.name}</h1>
        <div className="flex min-w-0 max-w-full flex-wrap gap-2 sm:gap-3">
          <Tabs
            basePath={`/t/${slug}`}
            param="sort"
            current={sort}
            params={query}
            options={[
              { value: "top", label: "Top" },
              { value: "new", label: "New" },
              { value: "week", label: "Trending" },
            ]}
          />
          <Tabs basePath={`/t/${slug}`} param="length" current={length} params={query} options={LENGTH_OPTIONS} />
        </div>
      </div>
      <VideoGrid videos={videos} ranked={sort !== "new"} empty={`No ${topic.name} videos here yet.`} />
    </div>
  );
}
