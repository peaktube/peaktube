"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatDuration, pct } from "@/lib/format";
import type { Review, Taxon } from "@/lib/types";
import { Player, type WatchState } from "@/components/Player";
import { VoteButtons, WatchMeter } from "@/components/VideoActions";

const select = "rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700";

export function ReviewVoter({
  review: initialReview,
  video,
  minVotes,
  topics,
  formats,
  initialWatch,
  skipIds,
}: {
  review: Review;
  video: { id: string; title: string; channelTitle: string; channelId: string; duration: number };
  minVotes: number;
  topics: Taxon[];
  formats: Taxon[];
  initialWatch: WatchState;
  skipIds: number[];
}) {
  const router = useRouter();
  const [watch, setWatch] = useState(initialWatch);
  const [review, setReview] = useState(initialReview);
  const [voted, setVoted] = useState<number>(0);
  const [topic, setTopic] = useState(initialReview.topic_slug ?? "");
  const [format, setFormat] = useState(initialReview.format_slug ?? "");
  const [error, setError] = useState<string | null>(null);

  const vote = async (value: 1 | -1) => {
    setError(null);
    const { data, error } = await createClient().rpc("cast_review_vote", {
      p_review_id: review.id,
      p_value: value,
      p_topic: topic || null,
      p_format: format || null,
    });
    if (error) return setError(error.message);
    setVoted(value);
    setReview(data as Review);
  };

  const next = () => router.refresh();
  const skip = () => router.push(`/vote?skip=${[...skipIds, review.id].join(",")}`);
  const progress = Math.min(100, (review.vote_count / minVotes) * 100);

  return (
    <div className="flex flex-col gap-5">
      <Player videoId={video.id} track onWatch={setWatch} />
      <div>
        <h2 className="text-lg font-semibold">{video.title}</h2>
        <p className="text-sm text-zinc-500">{video.channelTitle} · {formatDuration(video.duration)}</p>
        {review.reason && <p className="mt-2 italic text-zinc-700 dark:text-zinc-300">“{review.reason}”</p>}
      </div>

      <WatchMeter state={watch} />

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-zinc-500">Filed under</span>
        <select className={select} value={topic} onChange={(e) => setTopic(e.target.value)} disabled={!!voted}>
          {topics.map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
        </select>
        <select className={select} value={format} onChange={(e) => setFormat(e.target.value)} disabled={!!voted}>
          {formats.map((f) => <option key={f.slug} value={f.slug}>{f.name}</option>)}
        </select>
        <span className="text-xs text-zinc-400">Fix these if they’re wrong.</span>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {voted ? (
          <>
            <span className="font-medium">{voted === 1 ? "You voted Peak." : "You voted Not peak."}</span>
            <button onClick={next} className="rounded-full bg-zinc-900 px-5 py-2 font-medium text-white dark:bg-white dark:text-zinc-900">Next video →</button>
          </>
        ) : (
          <>
            <VoteButtons value={0} disabled={!watch.eligible} onVote={vote} />
            <button
              onClick={skip}
              className="flex items-center gap-2 rounded-full border border-zinc-300 px-4 py-2 font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              ↻ Show another
            </button>
          </>
        )}
      </div>
      {error && <p className="text-sm text-rose-600">{error}</p>}

      <div className="rounded-xl bg-zinc-100 p-4 dark:bg-zinc-900">
        {review.status === "pending" ? (
          <>
            <div className="flex justify-between text-sm">
              <span className="font-medium">{review.vote_count} of {minVotes} votes needed for a decision</span>
              {/* Confidence only after voting, so it doesn't sway the vote */}
              {voted ? <span className="text-zinc-500">Confidence {pct(review.confidence)}</span> : null}
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
              <div className="h-full bg-red-600" style={{ width: `${progress}%` }} />
            </div>
          </>
        ) : (
          <p className="text-sm font-medium">
            Your vote decided it: {review.status === "approved" ? "approved! " : "rejected. "}
            {review.status === "approved" && <Link href={`/v/${video.id}`} className="underline">See it live</Link>}
          </p>
        )}
      </div>
    </div>
  );
}
