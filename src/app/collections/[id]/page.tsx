import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getViewer, VIDEO_SELECT, type VideoRow } from "@/lib/queries";
import { VideoGrid } from "@/components/VideoCard";
import { ShareButton } from "@/components/ShareButton";
import { deleteCollection, removeFromCollection, updateCollection } from "../actions";

type Collection = {
  id: number;
  user_id: string;
  title: string;
  description: string;
  owner: { username: string | null } | null;
  items: { added_at: string; video: VideoRow | null }[];
};

const getCollection = cache(async (id: number) => {
  if (!Number.isSafeInteger(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase
    .from("collections")
    .select(`id, user_id, title, description, owner:profiles!collections_user_id_fkey(username), items:collection_items(added_at, video:videos(${VIDEO_SELECT}))`)
    .eq("id", id)
    .maybeSingle();
  return data as unknown as Collection | null;
});

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const c = await getCollection(Number((await params).id));
  if (!c) return {};
  const first = c.items.find((i) => i.video?.status === "approved")?.video;
  const description = c.description || `A Peak Tube collection${c.owner?.username ? ` by @${c.owner.username}` : ""}.`;
  return {
    title: `${c.title} · Peak Tube`,
    description,
    openGraph: { title: c.title, description, ...(first ? { images: [`https://i.ytimg.com/vi/${first.id}/hqdefault.jpg`] } : {}) },
  };
}

export default async function CollectionPage({ params }: { params: Promise<{ id: string }> }) {
  const c = await getCollection(Number((await params).id));
  if (!c) notFound();
  const viewer = await getViewer();
  const isOwner = viewer?.id === c.user_id;
  const videos = c.items
    .filter((i) => i.video?.status === "approved")
    .sort((a, b) => b.added_at.localeCompare(a.added_at))
    .map((i) => i.video!);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-zinc-500">
            <Link href="/collections" className="hover:underline">Collections</Link>
            {c.owner?.username && (
              <>
                {" · by "}
                <Link href={`/u/${c.owner.username}`} className="text-red-600 hover:underline">@{c.owner.username}</Link>
              </>
            )}
          </p>
          <h1 className="text-3xl font-black tracking-tight">{c.title}</h1>
          {c.description && <p className="mt-1 max-w-2xl text-zinc-600 dark:text-zinc-400">{c.description}</p>}
          <p className="mt-1 text-sm text-zinc-500">{videos.length} video{videos.length === 1 ? "" : "s"}</p>
        </div>
        <ShareButton path={`/collections/${c.id}`} title={c.title} />
      </div>

      <VideoGrid
        videos={videos}
        empty={isOwner ? "Empty for now. Open any video and tap “Save to…” to add it here." : "Nothing in this collection yet."}
        extra={
          isOwner
            ? (v) => (
                <form action={removeFromCollection.bind(null, c.id, v.id)}>
                  <button className="text-xs text-zinc-500 hover:text-rose-600 hover:underline">Remove from collection</button>
                </form>
              )
            : undefined
        }
      />

      {isOwner && (
        <details className="max-w-xl rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
          <summary className="cursor-pointer font-medium">Edit collection</summary>
          <form action={updateCollection.bind(null, c.id)} className="mt-4 flex flex-col gap-3">
            <input name="title" defaultValue={c.title} required minLength={2} maxLength={80} className="rounded-xl border border-zinc-300 bg-transparent px-4 py-2.5 dark:border-zinc-700" />
            <textarea
              name="description"
              defaultValue={c.description}
              maxLength={280}
              rows={3}
              placeholder="What ties these together? (optional)"
              className="rounded-xl border border-zinc-300 bg-transparent px-4 py-2.5 dark:border-zinc-700"
            />
            <button className="self-start rounded-full bg-zinc-900 px-5 py-2 font-medium text-white dark:bg-white dark:text-zinc-900">Save</button>
          </form>
          <form action={deleteCollection.bind(null, c.id)} className="mt-6 border-t border-zinc-200 pt-4 dark:border-zinc-800">
            <button className="text-sm text-rose-600 hover:underline">Delete this collection</button>
          </form>
        </details>
      )}
    </div>
  );
}
