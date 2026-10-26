import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Tabs } from "@/components/Tabs";

export default async function Leaderboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const period = params.period === "month" ? "month" : "week";
  const supabase = await createClient();
  const { data } = await supabase.rpc("leaderboard", { p_days: period === "month" ? 30 : 7 });
  const rows = (data ?? []) as { user_id: string; username: string | null; points: number }[];

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-black tracking-tight">Top curators</h1>
        <Tabs basePath="/leaderboard" param="period" current={period === "week" ? undefined : "month"} params={params}
          options={[{ value: undefined, label: "This week" }, { value: "month", label: "This month" }]} />
      </div>
      <p className="text-sm text-zinc-500">10 points per approved submission, plus 5 when one hits today’s top 10.</p>
      {rows.length ? (
        <ol className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {rows.map((r, i) => (
            <li key={r.user_id} className="flex items-center gap-4 px-4 py-3">
              <span className={`w-8 text-lg font-bold ${i < 3 ? "text-red-600" : "text-zinc-400"}`}>{i + 1}</span>
              {r.username ? <Link href={`/u/${r.username}`} className="flex-1 font-medium hover:underline">@{r.username}</Link> : <span className="flex-1">—</span>}
              <span className="font-semibold">{r.points}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-zinc-500">No points earned yet in this period.</p>
      )}
    </div>
  );
}
