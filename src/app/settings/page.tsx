import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getTaxonomy, getViewer } from "@/lib/queries";
import { PreferencesForm } from "@/components/PreferencesForm";
import { unmuteChannel, unmuteTopic } from "../actions";
import { PasswordForm } from "./PasswordForm";

export default async function Settings() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  const supabase = await createClient();
  const [{ topics, formats }, ut, uf, mt, mc] = await Promise.all([
    getTaxonomy(),
    supabase.from("user_topics").select("topic_slug").eq("user_id", viewer.id),
    supabase.from("user_formats").select("format_slug").eq("user_id", viewer.id),
    supabase.from("muted_topics").select("topic_slug, topics(name)").eq("user_id", viewer.id),
    supabase.from("muted_channels").select("channel_id, channels(title)").eq("user_id", viewer.id),
  ]);
  const mutedTopics = (mt.data ?? []) as unknown as { topic_slug: string; topics: { name: string } }[];
  const mutedChannels = (mc.data ?? []) as unknown as { channel_id: string; channels: { title: string } }[];

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-10">
      <h1 className="text-3xl font-black tracking-tight">Settings</h1>
      <PreferencesForm
        from="settings"
        username={viewer.username ?? ""}
        topics={topics}
        formats={formats}
        selectedTopics={(ut.data ?? []).map((r) => r.topic_slug)}
        selectedFormats={(uf.data ?? []).map((r) => r.format_slug)}
      />
      <PasswordForm />
      <section className="flex flex-col gap-3">
        <h2 className="font-semibold">Muted</h2>
        {!mutedTopics.length && !mutedChannels.length && <p className="text-sm text-zinc-500">Nothing muted. Use “Less like this” on any video.</p>}
        <ul className="flex flex-col divide-y divide-zinc-200 dark:divide-zinc-800">
          {mutedTopics.map((m) => (
            <li key={m.topic_slug} className="flex items-center justify-between py-2">
              <span>Topic: {m.topics.name}</span>
              <form action={unmuteTopic.bind(null, m.topic_slug)}><button className="text-sm text-red-600 hover:underline">Unmute</button></form>
            </li>
          ))}
          {mutedChannels.map((m) => (
            <li key={m.channel_id} className="flex items-center justify-between py-2">
              <span>Channel: {m.channels.title}</span>
              <form action={unmuteChannel.bind(null, m.channel_id)}><button className="text-sm text-red-600 hover:underline">Unmute</button></form>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
