"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

// Tells the feed which cards you actually saw (half on screen for a second) so that
// videos you keep scrolling past sink and fresh ones take their place.
export function ImpressionTracker() {
  useEffect(() => {
    const seen = new Set<string>();
    const pending = new Set<string>();
    const timers = new Map<Element, ReturnType<typeof setTimeout>>();
    const supabase = createClient();

    const flush = () => {
      if (!pending.size) return;
      const ids = [...pending];
      pending.clear();
      void supabase.rpc("record_impressions", { p_video_ids: ids });
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const id = (e.target as HTMLElement).dataset.videoId;
          if (!id || seen.has(id)) continue;
          if (e.isIntersecting) {
            timers.set(e.target, setTimeout(() => {
              seen.add(id);
              pending.add(id);
              observer.unobserve(e.target);
            }, 1000));
          } else {
            clearTimeout(timers.get(e.target));
            timers.delete(e.target);
          }
        }
      },
      { threshold: 0.5 },
    );
    document.querySelectorAll("[data-video-id]").forEach((el) => observer.observe(el));

    const interval = setInterval(flush, 4000);
    const onHide = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      flush();
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onHide);
      timers.forEach(clearTimeout);
      observer.disconnect();
    };
  }, []);
  return null;
}
