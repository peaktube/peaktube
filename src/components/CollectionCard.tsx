import Link from "next/link";
import { timeAgo } from "@/lib/format";

export type CollectionSummary = {
  id: number;
  title: string;
  description: string;
  updated_at: string;
  owner: { username: string | null } | null;
  items: { added_at: string; video: { id: string; thumbnail_url: string | null; status: string | null } | null }[];
};

export const COLLECTION_SELECT = "id, title, description, updated_at, owner:profiles!collections_user_id_fkey(username), items:collection_items(added_at, video:videos(id, thumbnail_url, status))";

export function CollectionCard({ c }: { c: CollectionSummary }) {
  const videos = c.items
    .filter((i) => i.video?.status === "approved")
    .sort((a, b) => b.added_at.localeCompare(a.added_at))
    .map((i) => i.video!);
  return (
    <Link href={`/collections/${c.id}`} className="group flex flex-col gap-2">
      <div className="grid aspect-video grid-cols-2 grid-rows-2 gap-0.5 overflow-hidden rounded-xl bg-zinc-200 dark:bg-zinc-800">
        {videos.slice(0, 4).map((v, i) => (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={v.id} src={v.thumbnail_url ?? ""} alt="" loading="lazy" className={`h-full w-full object-cover ${videos.length === 1 ? "col-span-2 row-span-2" : videos.length === 2 || (videos.length === 3 && i === 0) ? "row-span-2" : ""}`} />
        ))}
      </div>
      <div>
        <p className="font-semibold leading-snug group-hover:underline">{c.title}</p>
        <p className="text-sm text-zinc-500">
          {videos.length} video{videos.length === 1 ? "" : "s"}
          {c.owner?.username && ` · @${c.owner.username}`} · updated {timeAgo(c.updated_at)}
        </p>
      </div>
    </Link>
  );
}
