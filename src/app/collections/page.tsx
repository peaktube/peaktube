import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/queries";
import { COLLECTION_SELECT, CollectionCard, type CollectionSummary } from "@/components/CollectionCard";

export const metadata = { title: "Collections · Peak Tube" };

const grid = "grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";

export default async function Collections() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const [all, mine] = await Promise.all([
    supabase.from("collections").select(COLLECTION_SELECT).order("updated_at", { ascending: false }).limit(60),
    viewer
      ? supabase.from("collections").select(COLLECTION_SELECT).eq("user_id", viewer.id).order("updated_at", { ascending: false })
      : Promise.resolve({ data: [] }),
  ]);
  const myLists = (mine.data ?? []) as unknown as CollectionSummary[];
  // Others' lists, only ones with something in them.
  const others = ((all.data ?? []) as unknown as CollectionSummary[]).filter(
    (c) => !myLists.some((m) => m.id === c.id) && c.items.some((i) => i.video?.status === "approved"),
  );

  return (
    <div className="flex flex-col gap-10">
      <div>
        <h1 className="text-3xl font-black tracking-tight">Collections</h1>
        <p className="text-zinc-500">Hand-picked lists of peak videos. Make your own with “Save to…” on any video.</p>
      </div>
      {viewer && (
        <section className="flex flex-col gap-4">
          <h2 className="text-xl font-bold">Yours</h2>
          {myLists.length ? (
            <div className={grid}>{myLists.map((c) => <CollectionCard key={c.id} c={c} />)}</div>
          ) : (
            <p className="text-sm text-zinc-500">You haven’t made one yet. Open any video and tap “Save to…”.</p>
          )}
        </section>
      )}
      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-bold">From the community</h2>
        {others.length ? (
          <div className={grid}>{others.map((c) => <CollectionCard key={c.id} c={c} />)}</div>
        ) : (
          <p className="text-sm text-zinc-500">No collections yet. Be the first.</p>
        )}
      </section>
    </div>
  );
}
