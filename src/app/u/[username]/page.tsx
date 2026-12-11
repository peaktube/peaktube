import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getStats, getTaxonomy, getViewer, VIDEO_SELECT, type VideoRow } from "@/lib/queries";
import { pct, timeAgo } from "@/lib/format";
import { VideoGrid } from "@/components/VideoCard";
import { COLLECTION_SELECT, CollectionCard, type CollectionSummary } from "@/components/CollectionCard";

type Badge = { badge: "trended_week" | "monthly_1" | "scout"; scope: string; awarded_at: string };

function badgeLabel(b: Badge, topicName: (slug: string) => string) {
  if (b.badge === "trended_week") return { icon: "🔥", label: `Trended ${b.scope}` };
  if (b.badge === "monthly_1") return { icon: "🏆", label: `Monthly #1 · ${b.scope}` };
  return { icon: "🔭", label: `${topicName(b.scope)} scout` };
}

export default async function Profile({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("id, username, created_at").eq("username", username).maybeSingle();
  if (!profile) notFound();

  const viewer = await getViewer();
  const isMe = viewer?.id === profile.id;
  const [lists, stats, { topics }, badges, approved, mine] = await Promise.all([
    supabase.from("collections").select(COLLECTION_SELECT).eq("user_id", profile.id).order("updated_at", { ascending: false }),
    getStats(supabase, profile.id),
    getTaxonomy(),
    supabase.from("user_badges").select("badge, scope, awarded_at").eq("user_id", profile.id).order("awarded_at", { ascending: false }),
    supabase.from("videos").select(VIDEO_SELECT).eq("submitted_by", profile.id).eq("status", "approved").order("approved_at", { ascending: false }),
    isMe
      ? supabase.from("reviews").select("id, status, expired, vote_count, confidence, created_at, video:videos(id, title)")
          .eq("submitted_by", profile.id).eq("kind", "submission").neq("status", "approved").order("created_at", { ascending: false }).limit(20)
      : Promise.resolve({ data: [] }),
  ]);
  const topicName = (slug: string) => topics.find((t) => t.slug === slug)?.name ?? slug;
  const badgeList = [
    ...(stats.is_trusted ? [{ icon: "✅", label: "Trusted Curator" }] : []),
    ...((badges.data ?? []) as Badge[]).map((b) => badgeLabel(b, topicName)),
  ];
  const submissions = (mine.data ?? []) as unknown as {
    id: number; status: string; expired: boolean; vote_count: number; confidence: number; created_at: string;
    video: { id: string; title: string };
  }[];

  const Stat = ({ label, value }: { label: string; value: React.ReactNode }) => (
    <div className="rounded-xl bg-zinc-100 p-4 dark:bg-zinc-900">
      <p className="text-2xl font-bold">{value}</p>
      <p className="text-xs text-zinc-500">{label}</p>
    </div>
  );

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl font-black tracking-tight">@{profile.username}</h1>
        <p className="text-sm text-zinc-500">Curating since {new Date(profile.created_at).toLocaleDateString(undefined, { month: "long", year: "numeric" })}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Curator score" value={stats.curator_score} />
        <Stat label={`Approval rate (${stats.approved}/${stats.approved + stats.rejected})`} value={pct(stats.approval_rate)} />
        <Stat label={`Voter accuracy (${stats.votes_decided} decided)`} value={pct(stats.voter_accuracy)} />
        <Stat label="Vote weight" value={`${Number(stats.vote_weight).toFixed(2)}×`} />
      </div>
      {badgeList.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {badgeList.map((b) => (
            <span key={b.label} className="rounded-full border border-red-400 bg-red-50 px-3 py-1 text-sm font-medium dark:bg-red-950/40">
              {b.icon} {b.label}
            </span>
          ))}
        </div>
      )}
      {isMe && submissions.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-xl font-bold">Your submissions in progress</h2>
          <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {submissions.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-4 px-4 py-3 text-sm">
                <Link href={`/v/${s.video.id}`} className="line-clamp-1 font-medium hover:underline">{s.video.title}</Link>
                <span className="shrink-0 text-zinc-500">
                  {s.status === "pending"
                    ? `Voting · ${s.vote_count}/25 · ${pct(s.confidence)}`
                    : s.expired ? "Expired (no decision in 7 days)" : "Rejected"}{" "}
                  · {timeAgo(s.created_at)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-bold">Got in ({stats.approved})</h2>
        <VideoGrid videos={(approved.data ?? []) as unknown as VideoRow[]} empty="No approved submissions yet." />
      </section>
      {(lists.data ?? []).length > 0 && (
        <section className="flex flex-col gap-4">
          <h2 className="text-xl font-bold">Collections</h2>
          <div className="grid grid-cols-1 gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {((lists.data ?? []) as unknown as CollectionSummary[]).map((c) => <CollectionCard key={c.id} c={c} />)}
          </div>
        </section>
      )}
    </div>
  );
}
