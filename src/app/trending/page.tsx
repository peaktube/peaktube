import { createClient } from "@/lib/supabase/server";
import { getFeed, getTaxonomy, getViewer, parseSort } from "@/lib/queries";
import { VideoGrid } from "@/components/VideoCard";
import { Tabs } from "@/components/Tabs";

const WINDOW_TABS = [
  { value: "day", label: "Today" },
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
  { value: "top", label: "All time" },
];

export default async function Trending({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const viewer = await getViewer();
  const sort = parseSort(params.window, "day");
  // Signed-in users see their topics by default; "everyone" shows overall trending.
  const scope = viewer && params.scope !== "everyone" ? "mine" : "everyone";
  const { topics } = await getTaxonomy();
  const topic = topics.find((t) => t.slug === params.topic)?.slug;

  const supabase = await createClient();
  const videos = await getFeed(supabase, { sort: sort === "new" ? "day" : sort, topic, personal: scope === "mine", limit: 100 });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-black tracking-tight">Trending</h1>
        <div className="flex min-w-0 max-w-full flex-wrap gap-2 sm:gap-3">
          <Tabs basePath="/trending" param="window" current={sort} params={params} options={WINDOW_TABS} />
          {viewer && (
            <Tabs
              basePath="/trending"
              param="scope"
              current={scope === "mine" ? undefined : "everyone"}
              params={params}
              options={[{ value: undefined, label: "Your topics" }, { value: "everyone", label: "Everyone" }]}
            />
          )}
        </div>
      </div>
      <Tabs
        basePath="/trending"
        param="topic"
        current={topic}
        params={params}
        options={[{ value: undefined, label: "All topics" }, ...topics.map((t) => ({ value: t.slug, label: t.name }))]}
      />
      <VideoGrid videos={videos} ranked empty="Nothing has been voted on in this window yet." />
    </div>
  );
}
