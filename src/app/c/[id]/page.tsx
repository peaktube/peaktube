import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getFeed, parseSort } from "@/lib/queries";
import { VideoGrid } from "@/components/VideoCard";
import { Tabs } from "@/components/Tabs";

export default async function ChannelPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const supabase = await createClient();
  const { data: channel } = await supabase.from("channels").select("id, title").eq("id", id).maybeSingle();
  if (!channel) notFound();
  const sort = parseSort(query.sort, "top");
  const videos = await getFeed(supabase, { sort, channel: id, limit: 100 });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-black tracking-tight">{channel.title}</h1>
          <a href={`https://www.youtube.com/channel/${id}`} target="_blank" rel="noreferrer" className="text-sm text-zinc-500 hover:underline">
            View on YouTube ↗
          </a>
        </div>
        <Tabs basePath={`/c/${id}`} param="sort" current={sort} params={query} options={[{ value: "top", label: "Top" }, { value: "new", label: "New" }]} />
      </div>
      <VideoGrid videos={videos} empty="No approved videos from this channel yet." />
    </div>
  );
}
