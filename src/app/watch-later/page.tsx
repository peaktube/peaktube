import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getViewer, VIDEO_SELECT, type VideoRow } from "@/lib/queries";
import { VideoGrid } from "@/components/VideoCard";

export default async function WatchLater() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  const supabase = await createClient();
  const { data } = await supabase
    .from("watch_later")
    .select(`created_at, video:videos(${VIDEO_SELECT})`)
    .eq("user_id", viewer.id)
    .order("created_at", { ascending: false });
  const videos = ((data ?? []) as unknown as { video: VideoRow }[]).map((r) => r.video).filter((v) => v.status === "approved");

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-black tracking-tight">Watch Later</h1>
      <VideoGrid videos={videos} empty="Save videos with “+ Watch Later” and they’ll show up here." />
    </div>
  );
}
