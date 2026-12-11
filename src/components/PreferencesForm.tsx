"use client";

import { useActionState } from "react";
import { savePreferences, type PrefsState } from "@/app/actions";
import type { Taxon } from "@/lib/types";

function Chips({ name, options, selected }: { name: string; options: Taxon[]; selected: string[] }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <label key={o.slug} className="cursor-pointer">
          <input type="checkbox" name={name} value={o.slug} defaultChecked={selected.includes(o.slug)} className="peer sr-only" />
          <span className="block rounded-full border border-zinc-300 px-3.5 py-1.5 text-sm font-medium transition peer-checked:border-red-600 peer-checked:bg-red-600 peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-red-400 dark:border-zinc-700">
            {o.name}
          </span>
        </label>
      ))}
    </div>
  );
}

export function PreferencesForm({
  from,
  username,
  topics,
  formats,
  selectedTopics,
  selectedFormats,
  next,
}: {
  from: "onboarding" | "settings";
  next?: string;
  username: string;
  topics: Taxon[];
  formats: Taxon[];
  selectedTopics: string[];
  selectedFormats: string[];
}) {
  const [state, action, pending] = useActionState<PrefsState, FormData>(savePreferences, {});
  return (
    <form action={action} className="flex flex-col gap-8">
      <input type="hidden" name="from" value={from} />
      {next && <input type="hidden" name="next" value={next} />}
      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Username</h2>
        <div className="flex max-w-sm items-center rounded-xl border border-zinc-300 px-3 dark:border-zinc-700">
          <span className="text-zinc-400">@</span>
          <input name="username" defaultValue={username} required className="flex-1 bg-transparent px-1 py-2.5 outline-none" placeholder="your_name" />
        </div>
        <p className="text-xs text-zinc-500">Shown as “Spotted by @you” on every video you get in.</p>
      </section>
      <section className="flex flex-col gap-3">
        <div>
          <h2 className="font-semibold">Topics</h2>
          <p className="text-sm text-zinc-500">Your feed and Vote queue only show these.</p>
        </div>
        <Chips name="topics" options={topics} selected={selectedTopics} />
      </section>
      <section className="flex flex-col gap-3">
        <div>
          <h2 className="font-semibold">Formats</h2>
          <p className="text-sm text-zinc-500">What kinds of videos do you want?</p>
        </div>
        <Chips name="formats" options={formats} selected={selectedFormats} />
      </section>
      <div className="flex items-center gap-4">
        <button disabled={pending} className="rounded-full bg-zinc-900 px-6 py-2.5 font-medium text-white disabled:opacity-50 dark:bg-white dark:text-zinc-900">
          {from === "onboarding" ? "Start watching" : "Save"}
        </button>
        {state.error && <p className="text-sm text-rose-600">{state.error}</p>}
        {state.saved && <p className="text-sm text-emerald-600">Saved.</p>}
      </div>
    </form>
  );
}
