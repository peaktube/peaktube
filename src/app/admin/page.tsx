import Link from "next/link";
import { getTaxonomy } from "@/lib/queries";
import { formatDuration, pct, timeAgo } from "@/lib/format";
import { AddVideoForm } from "./AddVideoForm";
import { requireAdmin } from "@/lib/admin";
import { approveReview, rejectReview, removeVideo, setCategory, updateConfig } from "./actions";

type PendingReview = {
  id: number;
  kind: "submission" | "revote";
  reason: string | null;
  topic_slug: string | null;
  format_slug: string | null;
  up_weight: number;
  down_weight: number;
  vote_count: number;
  confidence: number;
  created_at: string;
  video: { id: string; title: string; thumbnail_url: string | null; duration_seconds: number };
  submitter: { username: string | null } | null;
};

type ApprovedVideo = {
  id: string;
  title: string;
  topic_slug: string | null;
  format_slug: string | null;
  approved_at: string | null;
  channel: { title: string } | null;
};

const small = "rounded-full border px-3 py-1 text-xs font-medium";
const select = "rounded-md border border-zinc-300 bg-transparent px-2 py-1 text-xs dark:border-zinc-700";

export default async function Admin() {
  const admin = await requireAdmin();
  const [{ topics, formats }, reviews, videos, config] = await Promise.all([
    getTaxonomy(),
    admin
      .from("reviews")
      .select("*, video:videos(id, title, thumbnail_url, duration_seconds), submitter:profiles(username)")
      .eq("status", "pending")
      .order("created_at"),
    admin
      .from("videos")
      .select("id, title, topic_slug, format_slug, approved_at, channel:channels(title)")
      .eq("status", "approved")
      .order("approved_at", { ascending: false }),
    admin.from("app_config").select("*").order("key"),
  ]);
  const pending = (reviews.data ?? []) as unknown as PendingReview[];
  const approved = (videos.data ?? []) as unknown as ApprovedVideo[];
  const name = (list: { slug: string; name: string }[], slug: string | null) => list.find((t) => t.slug === slug)?.name ?? "—";

  return (
    <div className="flex flex-col gap-12">
      <h1 className="text-3xl font-black tracking-tight">Admin</h1>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Waiting for a decision ({pending.length})</h2>
        {!pending.length && <p className="text-sm text-zinc-500">Nothing in the vote queue.</p>}
        <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
          {pending.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-4 py-3">
              {r.video.thumbnail_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.video.thumbnail_url} alt="" className="h-16 w-28 rounded-md object-cover" />
              )}
              <div className="min-w-0 flex-1">
                <Link href={`/v/${r.video.id}`} className="font-medium hover:underline">{r.video.title}</Link>
                <p className="text-sm text-zinc-500">
                  {r.kind === "revote" ? "Re-vote" : `Submitted by @${r.submitter?.username ?? "unknown"}`} · {timeAgo(r.created_at)} ·{" "}
                  {formatDuration(r.video.duration_seconds)} · {name(topics, r.topic_slug)} / {name(formats, r.format_slug)}
                </p>
                {r.reason && <p className="text-sm italic">“{r.reason}”</p>}
                <p className="text-sm text-zinc-500">
                  {r.vote_count} votes ({Number(r.up_weight).toFixed(1)} up, {Number(r.down_weight).toFixed(1)} down) · confidence {pct(r.confidence)}
                </p>
              </div>
              <div className="flex gap-2">
                <form action={approveReview.bind(null, r.id)}>
                  <button className={`${small} border-emerald-600 bg-emerald-600 text-white`}>Approve</button>
                </form>
                <form action={rejectReview.bind(null, r.id)}>
                  <button className={`${small} border-rose-600 text-rose-600`}>Reject</button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Add a video directly</h2>
        <p className="text-sm text-zinc-500">Goes straight onto the site as approved, with no vote.</p>
        <AddVideoForm topics={topics} formats={formats} />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">On the site ({approved.length})</h2>
        <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
          {approved.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <Link href={`/v/${v.id}`} className="font-medium hover:underline">{v.title}</Link>
                <p className="text-xs text-zinc-500">{v.channel?.title}{v.approved_at && ` · approved ${timeAgo(v.approved_at)}`}</p>
              </div>
              <form action={setCategory.bind(null, v.id)} className="flex items-center gap-2">
                <select name="topic" defaultValue={v.topic_slug ?? ""} className={select}>
                  {topics.map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
                </select>
                <select name="format" defaultValue={v.format_slug ?? ""} className={select}>
                  {formats.map((f) => <option key={f.slug} value={f.slug}>{f.name}</option>)}
                </select>
                <button className={`${small} border-zinc-300 dark:border-zinc-700`}>Save</button>
              </form>
              <form action={removeVideo.bind(null, v.id)}>
                <button className={`${small} border-rose-600 text-rose-600`}>Remove</button>
              </form>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-bold">Rules and numbers</h2>
        <p className="text-sm text-zinc-500">Changes apply right away.</p>
        <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
          {(config.data ?? []).map((c: { key: string; value: number; note: string | null }) => (
            <li key={c.key} className="flex flex-wrap items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-sm">{c.key}</p>
                <p className="text-xs text-zinc-500">{c.note}</p>
              </div>
              <form action={updateConfig.bind(null, c.key)} className="flex items-center gap-2">
                <input name="value" type="number" step="any" defaultValue={c.value} className={`${select} w-24`} />
                <button className={`${small} border-zinc-300 dark:border-zinc-700`}>Save</button>
              </form>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
