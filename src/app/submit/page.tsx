import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getStats, getTaxonomy, getViewer } from "@/lib/queries";
import { SubmitForm } from "./SubmitForm";

export default async function Submit({ searchParams }: { searchParams: Promise<{ url?: string; from?: string }> }) {
  const { url, from } = await searchParams;
  const fromShortcut = from === "shortcut";
  // Lets us see in the Vercel logs whether the iPhone shortcut is sending links.
  if (fromShortcut) console.log(`[shortcut] submit opened, link ${url ? `received: ${url.slice(0, 120)}` : "MISSING"}`);
  const viewer = await getViewer();
  const here = encodeURIComponent(url ? `/submit?${fromShortcut ? "from=shortcut&" : ""}url=${encodeURIComponent(url)}` : "/submit");
  if (!viewer) redirect(`/login?next=${here}`);
  if (!viewer.onboarded) redirect(`/onboarding?next=${here}`);
  const supabase = await createClient();
  const [stats, { topics, formats }] = await Promise.all([getStats(supabase, viewer.id), getTaxonomy()]);
  const left = Math.max(0, stats.daily_cap - stats.submissions_today);

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div>
        <h1 className="text-3xl font-black tracking-tight">Submit a video</h1>
        <p className="text-zinc-500">
          Watched something great? Paste the link. Other people in that topic will watch it and vote.
        </p>
        <p className="mt-1 text-sm">
          <Link href="/share" className="font-medium text-red-600 hover:underline">On iPhone? Share straight from the YouTube app →</Link>
        </p>
      </div>
      {fromShortcut && !url && (
        <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          The shortcut opened, but no video link came with it. Try sharing again from the video’s Share button, or paste the link below.
        </div>
      )}
      <div className="rounded-xl bg-zinc-100 px-4 py-3 text-sm dark:bg-zinc-900">
        <strong>{left}</strong> of {stats.daily_cap} submissions left today.{" "}
        {stats.is_trusted ? (
          <span className="text-red-600">Trusted Curator: you get the higher cap.</span>
        ) : (
          <span className="text-zinc-500">Your cap rises to 5 when over 70% of your picks get approved.</span>
        )}
      </div>
      {left > 0 ? (
        <SubmitForm topics={topics} formats={formats} initialUrl={url ?? ""} />
      ) : (
        <p className="text-zinc-500">
          You’re out of submissions for today. Meanwhile, <Link href="/vote" className="text-red-600 underline">help vote</Link> on other people’s picks.
        </p>
      )}
      <details className="text-sm text-zinc-500">
        <summary className="cursor-pointer font-medium">The rules</summary>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>Longer than 3 minutes, no Shorts or live streams.</li>
          <li>Not already on Peak Tube or being voted on.</li>
          <li>Rejected videos can be resubmitted after 90 days.</li>
          <li>A video gets in with 25+ votes and 70%+ confidence; below 50%, or no decision after 7 days, it’s rejected.</li>
        </ul>
      </details>
    </div>
  );
}
