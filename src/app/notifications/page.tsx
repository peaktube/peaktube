import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getViewer } from "@/lib/queries";
import { timeAgo } from "@/lib/format";

export const metadata = { title: "Notifications · Peak Tube" };

const ICON: Record<string, string> = { approved: "✅", rejected: "✖️", trended: "🔥", badge: "🏅" };

export default async function Notifications() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login?next=/notifications");
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("id, kind, video_id, body, created_at, read_at")
    .eq("user_id", viewer.id)
    .order("created_at", { ascending: false })
    .limit(50);
  const items = data ?? [];
  // Opening the page counts as reading them; the ones that were new stay highlighted this time.
  if (items.some((n) => !n.read_at)) await supabase.rpc("mark_notifications_read");

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <h1 className="text-3xl font-black tracking-tight">Notifications</h1>
      {!items.length ? (
        <p className="text-zinc-500">
          Nothing yet. <Link href="/submit" className="text-red-600 underline">Submit a video</Link> and you’ll hear here when it gets in.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
          {items.map((n) => {
            const body = (
              <div className={`flex gap-3 rounded-lg px-2 py-3 ${n.read_at ? "" : "bg-red-50 dark:bg-red-950/30"}`}>
                <span className="text-lg">{ICON[n.kind] ?? "•"}</span>
                <div className="min-w-0 flex-1">
                  <p className="leading-snug">{n.body}</p>
                  <p className="text-xs text-zinc-500">{timeAgo(n.created_at)}</p>
                </div>
              </div>
            );
            return <li key={n.id}>{n.video_id ? <Link href={`/v/${n.video_id}`} className="block hover:opacity-80">{body}</Link> : body}</li>;
          })}
        </ul>
      )}
    </div>
  );
}
