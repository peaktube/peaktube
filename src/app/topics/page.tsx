import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getTaxonomy } from "@/lib/queries";

export default async function Topics() {
  const { topics } = await getTaxonomy();
  const supabase = await createClient();
  const { data } = await supabase.from("videos").select("topic_slug").eq("status", "approved");
  const counts = new Map<string, number>();
  for (const r of data ?? []) counts.set(r.topic_slug, (counts.get(r.topic_slug) ?? 0) + 1);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-3xl font-black tracking-tight">Topics</h1>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {topics.map((t) => (
          <Link key={t.slug} href={`/t/${t.slug}`} className="rounded-xl border border-zinc-200 p-5 transition hover:border-red-600 dark:border-zinc-800">
            <p className="text-lg font-semibold">{t.name}</p>
            <p className="text-sm text-zinc-500">{counts.get(t.slug) ?? 0} videos</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
