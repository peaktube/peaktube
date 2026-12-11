"use client";

import { useEffect, useRef } from "react";
import { createClient } from "@/lib/supabase/client";

type YTPlayer = {
  getCurrentTime(): number;
  getPlayerState(): number;
  destroy(): void;
};

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: HTMLElement,
        opts: {
          videoId: string;
          width?: string;
          height?: string;
          playerVars?: Record<string, number | string>;
          events?: { onStateChange?: (e: { data: number }) => void };
        },
      ) => YTPlayer;
      PlayerState: { PLAYING: number };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<void> | null = null;
function loadApi() {
  if (window.YT?.Player) return Promise.resolve();
  apiPromise ??= new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(s);
  });
  return apiPromise;
}

export type WatchState = { watched: number; required: number; eligible: boolean };

const HEARTBEAT_SECONDS = 10;

// The official YouTube embed, untouched. While it plays we measure real
// playback (seeks don't count) and report it to the server, which decides when
// a vote is allowed.
export function Player({
  videoId,
  track,
  onWatch,
  onEnded,
  start,
}: {
  start?: number;
  videoId: string;
  track: boolean;
  onWatch?: (s: WatchState) => void;
  onEnded?: () => void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const onWatchRef = useRef(onWatch);
  onWatchRef.current = onWatch;
  const startRef = useRef(start); // only used when the player is created
  const onEndedRef = useRef(onEnded);
  onEndedRef.current = onEnded;

  useEffect(() => {
    let player: YTPlayer | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let lastTime: number | null = null;
    let pending = 0;
    let started = false;
    let cancelled = false;
    const supabase = createClient();

    const send = async (seconds: number) => {
      const { data } = await supabase.rpc("record_watch", { p_video_id: videoId, p_seconds: seconds });
      const row = Array.isArray(data) ? data[0] : data;
      if (row && !cancelled) {
        onWatchRef.current?.({
          watched: Number(row.watched_seconds),
          required: Number(row.required_seconds),
          eligible: row.eligible,
        });
      }
    };

    const flush = () => {
      if (pending > 0) {
        const s = pending;
        pending = 0;
        void send(s);
      }
    };

    const tick = () => {
      if (!player) return;
      const t = player.getCurrentTime();
      if (lastTime != null) {
        const delta = t - lastTime;
        // ~1s per tick at normal speed, up to ~2s at 2x; anything else is a seek
        if (delta > 0 && delta <= 2.5) pending += delta;
      }
      lastTime = t;
      if (pending >= HEARTBEAT_SECONDS) flush();
    };

    loadApi().then(() => {
      if (cancelled || !host.current || !window.YT) return;
      const el = document.createElement("div");
      host.current.replaceChildren(el);
      player = new window.YT.Player(el, {
        videoId,
        width: "100%",
        height: "100%",
        playerVars: { rel: 0, playsinline: 1, ...(startRef.current ? { start: Math.floor(startRef.current) } : {}) },
        events: {
          onStateChange: (e) => {
            if (e.data === 0) onEndedRef.current?.(); // ended
            if (!track) return;
            if (e.data === window.YT!.PlayerState.PLAYING) {
              if (!started) {
                started = true;
                void send(0); // starts the server-side clock
              }
              lastTime = player!.getCurrentTime();
              timer ??= setInterval(tick, 1000);
            } else {
              if (timer) clearInterval(timer);
              timer = null;
              tick();
              lastTime = null;
              flush();
            }
          },
        },
      });
    });

    return () => {
      cancelled = true;
      if (timer) clearInterval(timer);
      flush();
      player?.destroy();
    };
  }, [videoId, track]);

  return <div ref={host} className="aspect-video w-full overflow-hidden rounded-xl bg-black" />;
}
