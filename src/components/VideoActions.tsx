"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Player, type WatchState } from "./Player";
import { muteChannel, muteTopic, toggleWatchLater } from "@/app/actions";

export function WatchMeter({ state }: { state: WatchState }) {
  const pctDone = Math.min(100, (state.watched / Math.max(1, state.required)) * 100);
  const left = Math.max(0, Math.ceil(state.required - state.watched));
  return (
    <div className="flex items-center gap-3 text-sm">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
        <div className="h-full bg-red-600 transition-all" style={{ width: `${pctDone}%` }} />
      </div>
      <span className="shrink-0 text-zinc-500">
        {state.eligible ? "Your vote counts" : `Watch ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")} more to vote`}
      </span>
    </div>
  );
}

export function VoteButtons({
  value,
  disabled,
  onVote,
}: {
  value: number;
  disabled: boolean;
  onVote: (v: 1 | -1) => void;
}) {
  const base = "flex items-center gap-1.5 rounded-full border px-3 py-2 text-sm font-medium sm:gap-2 sm:px-4 sm:text-base transition disabled:cursor-not-allowed disabled:opacity-40";
  return (
    <div className="flex gap-2">
      <button
        disabled={disabled}
        onClick={() => onVote(1)}
        className={`${base} ${value === 1 ? "border-emerald-600 bg-emerald-600 text-white" : "border-zinc-300 hover:border-emerald-600 dark:border-zinc-700"}`}
      >
        ▲ Peak
      </button>
      <button
        disabled={disabled}
        onClick={() => onVote(-1)}
        className={`${base} ${value === -1 ? "border-rose-600 bg-rose-600 text-white" : "border-zinc-300 hover:border-rose-600 dark:border-zinc-700"}`}
      >
        ▼ Not peak
      </button>
    </div>
  );
}

// Player + ongoing voting + organization buttons for an approved video.
export function ApprovedVideo({
  videoId,
  topic,
  channelId,
  signedIn,
  initialVote,
  initialWatch,
  initialWatchLater,
  next,
  start,
}: {
  start?: number;
  next?: { id: string; title: string };
  videoId: string;
  topic: { slug: string; name: string } | null;
  channelId: string;
  signedIn: boolean;
  initialVote: number;
  initialWatch: WatchState;
  initialWatchLater: boolean;
}) {
  const [watch, setWatch] = useState(initialWatch);
  const [vote, setVote] = useState(initialVote);
  const [later, setLater] = useState(initialWatchLater);
  const [muted, setMuted] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const router = useRouter();
  // Counts down to the next video once this one ends; null when not counting.
  const [countdown, setCountdown] = useState<number | null>(null);
  useEffect(() => {
    if (countdown == null || !next) return;
    if (countdown <= 0) {
      router.push(`/v/${next.id}`);
      return;
    }
    const t = setTimeout(() => setCountdown(countdown - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown, next, router]);

  const castVote = async (v: 1 | -1) => {
    const next = vote === v ? 0 : v;
    setError(null);
    const { error } = await createClient().rpc("cast_video_vote", { p_video_id: videoId, p_value: next });
    if (error) setError(error.message);
    else setVote(next);
  };

  return (
    <div className="flex flex-col gap-4">
      <Player videoId={videoId} start={start} track={signedIn} onWatch={setWatch} onEnded={() => next && setCountdown(5)} />
      {countdown != null && next && (
        <div className="flex items-center gap-3 rounded-xl bg-zinc-900 p-3 text-sm text-white dark:bg-zinc-800">
          <div className="min-w-0 flex-1">
            <p className="text-zinc-400">Up next in {countdown}s</p>
            <p className="truncate font-semibold">{next.title}</p>
          </div>
          <button onClick={() => setCountdown(null)} className="shrink-0 rounded-full px-3 py-1.5 font-medium text-zinc-300 hover:bg-white/10">
            Cancel
          </button>
          <Link href={`/v/${next.id}`} className="shrink-0 rounded-full bg-white px-4 py-1.5 font-semibold text-zinc-900">
            Play now
          </Link>
        </div>
      )}
      {signedIn ? (
        <>
          <WatchMeter state={watch} />
          <div className="flex flex-wrap items-center gap-2">
            <VoteButtons value={vote} disabled={!watch.eligible} onVote={castVote} />
            <button
              onClick={() => startTransition(async () => setLater(await toggleWatchLater(videoId)))}
              className="rounded-full border border-zinc-300 px-3 py-2 text-sm font-medium sm:px-4 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
            >
              {later ? "✓ In Watch Later" : "+ Watch Later"}
            </button>
            <details className="relative">
              <summary className="cursor-pointer list-none rounded-full border border-zinc-300 px-3 py-2 text-sm sm:px-4 font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800">
                Less like this
              </summary>
              <div className="fixed inset-x-4 bottom-24 z-40 flex flex-col rounded-xl border border-zinc-200 bg-white p-1 shadow-lg sm:absolute sm:inset-x-auto sm:bottom-auto sm:mt-2 sm:w-56 dark:border-zinc-700 dark:bg-zinc-900">
                {topic && (
                  <button
                    className="rounded-lg px-3 py-2 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
                    onClick={() => startTransition(async () => { await muteTopic(topic.slug); setMuted(`Muted ${topic.name}`); })}
                  >
                    Mute topic: {topic.name}
                  </button>
                )}
                <button
                  className="rounded-lg px-3 py-2 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  onClick={() => startTransition(async () => { await muteChannel(channelId); setMuted("Muted this channel"); })}
                >
                  Mute this channel
                </button>
              </div>
            </details>
          </div>
          {muted && <p className="text-sm text-zinc-500">{muted}. You can undo this in <Link href="/settings" className="underline">settings</Link>.</p>}
          {error && <p className="text-sm text-rose-600">{error}</p>}
        </>
      ) : (
        <p className="text-sm text-zinc-500">
          <Link href="/login" className="font-medium text-red-600 hover:underline">Sign in</Link> to vote and save videos.
        </p>
      )}
    </div>
  );
}
