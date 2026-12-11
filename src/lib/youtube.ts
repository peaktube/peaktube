import "server-only";

const ID = /^[A-Za-z0-9_-]{11}$/;

export type ParsedLink = { id: string; isShort: boolean } | null;

// Accepts watch, youtu.be, embed, live, shorts and m. links, or a bare video id.
// Also finds the link inside shared text like "Great video https://youtu.be/…".
export function parseYouTubeUrl(input: string): ParsedLink {
  const raw = (input.match(/https?:\/\/\S+/)?.[0] ?? input).trim();
  if (ID.test(raw)) return { id: raw, isShort: false };
  let url: URL;
  try {
    url = new URL(raw.startsWith("http") ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, "");
  let id: string | null = null;
  let isShort = false;
  if (host === "youtu.be") {
    id = url.pathname.slice(1).split("/")[0];
  } else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const [, first, second] = url.pathname.split("/");
    if (first === "watch") id = url.searchParams.get("v");
    else if (first === "shorts") [id, isShort] = [second, true];
    else if (first === "embed" || first === "live" || first === "v") id = second;
  }
  return id && ID.test(id) ? { id, isShort } : null;
}

// ISO 8601 duration (PT1H2M3S) -> seconds
export function parseDuration(iso: string) {
  const m = iso.match(/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!m) return 0;
  const [, d, h, min, s] = m.map((x) => Number(x ?? 0));
  return d * 86400 + h * 3600 + min * 60 + s;
}

export type YouTubeVideo = {
  id: string;
  channelId: string;
  channelTitle: string;
  title: string;
  description: string;
  tags: string[];
  durationSeconds: number;
  thumbnailUrl: string | null;
  publishedAt: string;
  embeddable: boolean;
  isLive: boolean;
};

type ApiThumb = { url: string };
type ApiItem = {
  id: string;
  snippet: {
    channelId: string;
    channelTitle: string;
    title: string;
    description: string;
    tags?: string[];
    publishedAt: string;
    liveBroadcastContent: string;
    thumbnails: Record<string, ApiThumb | undefined>;
  };
  contentDetails: { duration: string };
  status: { embeddable: boolean };
};

// One quota unit per call (videos.list), for up to 50 ids.
export async function fetchVideos(ids: string[]): Promise<YouTubeVideo[]> {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) throw new Error("YOUTUBE_API_KEY is not set");
  const params = new URLSearchParams({ part: "snippet,contentDetails,status", id: ids.join(","), key });
  const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?${params}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`YouTube API error ${res.status}`);
  const data = (await res.json()) as { items: ApiItem[] };
  return data.items.map((it) => {
    const t = it.snippet.thumbnails;
    return {
      id: it.id,
      channelId: it.snippet.channelId,
      channelTitle: it.snippet.channelTitle,
      title: it.snippet.title,
      description: it.snippet.description,
      tags: it.snippet.tags ?? [],
      durationSeconds: parseDuration(it.contentDetails.duration),
      thumbnailUrl: (t.maxres ?? t.standard ?? t.high ?? t.medium ?? t.default)?.url ?? null,
      publishedAt: it.snippet.publishedAt,
      embeddable: it.status.embeddable,
      isLive: it.snippet.liveBroadcastContent !== "none",
    };
  });
}
