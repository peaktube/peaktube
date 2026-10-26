// Seeds hand-picked videos as already approved so the site isn't empty at launch.
// Usage: node --env-file=.env.local scripts/seed.mjs seed/videos.json
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

const file = process.argv[2] ?? "seed/videos.json";
const picks = JSON.parse(fs.readFileSync(file, "utf8"));
const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
});

const idOf = (url) => url.match(/(?:v=|youtu\.be\/|embed\/|live\/)([A-Za-z0-9_-]{11})/)?.[1] ?? url;
const seconds = (iso) => {
  const [, d, h, m, s] = iso.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/).map((x) => Number(x ?? 0));
  return d * 86400 + h * 3600 + m * 60 + s;
};

const byId = new Map(picks.map((p) => [idOf(p.url), p]));
const ids = [...byId.keys()];
let added = 0;

for (let i = 0; i < ids.length; i += 50) {
  const batch = ids.slice(i, i + 50);
  const params = new URLSearchParams({ part: "snippet,contentDetails,status", id: batch.join(","), key: process.env.YOUTUBE_API_KEY });
  const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?${params}`);
  if (!res.ok) throw new Error(`YouTube API ${res.status}: ${await res.text()}`);
  const { items } = await res.json();
  const found = new Set(items.map((it) => it.id));
  for (const id of batch) if (!found.has(id)) console.warn(`skip ${id}: not found on YouTube`);

  for (const it of items) {
    const pick = byId.get(it.id);
    const duration = seconds(it.contentDetails.duration);
    if (!it.status.embeddable) { console.warn(`skip ${it.id}: embedding disabled`); continue; }
    if (duration <= 180) { console.warn(`skip ${it.id}: too short`); continue; }
    const t = it.snippet.thumbnails;
    await supabase.from("channels").upsert({ id: it.snippet.channelId, title: it.snippet.channelTitle });
    const { error } = await supabase.from("videos").upsert({
      id: it.id,
      channel_id: it.snippet.channelId,
      title: it.snippet.title,
      description: it.snippet.description,
      duration_seconds: duration,
      thumbnail_url: (t.maxres ?? t.standard ?? t.high ?? t.medium ?? t.default)?.url ?? null,
      published_at: it.snippet.publishedAt,
      status: "approved",
      topic_slug: pick.topic,
      format_slug: pick.format,
      reason: pick.reason ?? null,
      approved_at: new Date().toISOString(),
    });
    if (error) console.warn(`skip ${it.id}: ${error.message}`);
    else added++;
  }
}
console.log(`Seeded ${added} of ${ids.length} videos.`);
