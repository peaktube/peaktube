import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getTaxonomy, getViewer } from "@/lib/queries";
import { requiredWatchSeconds } from "@/lib/format";
import type { Review, Video } from "@/lib/types";
import { ReviewVoter } from "./ReviewVoter";

export default async function Vote({ searchParams }: { searchParams: Promise<{ skip?: string }> }) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  if (!viewer.onboarded) redirect("/onboarding");

  const { skip } = await searchParams;
  const skipIds = (skip ?? "").split(",").map(Number).filter(Boolean);
  const supabase = await createClient();
  const { data: reviews } = await supabase.rpc("next_review", { p_skip: skipIds });
  const review = (reviews as Review[] | null)?.[0];

  if (!review) {
    return (
      <div className="mx-auto max-w-xl py-16 text-center">
        <h1 className="text-2xl font-bold">You’re all caught up</h1>
        <p className="mt-2 text-zinc-500">
          No pending videos in your topics right now{skipIds.length ? " (besides the ones you skipped)" : ""}.{" "}
          <Link href="/submit" className="text-red-600 underline">Submit one</Link>, or{" "}
          <Link href="/settings" className="text-red-600 underline">follow more topics</Link>.
        </p>
        {skipIds.length > 0 && <Link href="/vote" className="mt-4 inline-block text-sm underline">Show skipped videos again</Link>}
      </div>
    );
  }

  const [{ data: video }, { data: watch }, { topics, formats }, minVotes] = await Promise.all([
    supabase.from("videos").select("*, channel:channels(title)").eq("id", review.video_id).single(),
    supabase.from("watch_progress").select("watched_seconds, eligible").eq("user_id", viewer.id).eq("video_id", review.video_id).maybeSingle(),
    getTaxonomy(),
    supabase.from("app_config").select("value").eq("key", "decision_min_votes").single(),
  ]);
  const v = video as Video & { channel: { title: string } };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-4">
      <div className="flex items-baseline justify-between">
        <h1 className="text-2xl font-black tracking-tight">Vote</h1>
        <p className="text-sm text-zinc-500">
          {review.kind === "revote" ? "Re-vote: this video’s rating dropped. Does it still belong?" : "Is this peak YouTube?"}
        </p>
      </div>
      <ReviewVoter
        key={review.id}
        review={review}
        video={{ id: v.id, title: v.title, channelTitle: v.channel.title, channelId: v.channel_id, duration: v.duration_seconds }}
        minVotes={Number(minVotes.data?.value ?? 25)}
        topics={topics}
        formats={formats}
        initialWatch={{
          watched: Number(watch?.watched_seconds ?? 0),
          required: requiredWatchSeconds(v.duration_seconds),
          eligible: watch?.eligible ?? false,
        }}
        skipIds={skipIds}
      />
    </div>
  );
}
