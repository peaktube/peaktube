"use client";

import { useActionState } from "react";
import type { Taxon } from "@/lib/types";
import { addVideo, type AddState } from "./actions";

const input = "rounded-lg border border-zinc-300 bg-transparent px-3 py-2 text-sm dark:border-zinc-700";

export function AddVideoForm({ topics, formats }: { topics: Taxon[]; formats: Taxon[] }) {
  const [state, action, pending] = useActionState<AddState, FormData>(addVideo, {});
  return (
    <form action={action} className="flex flex-col gap-3">
      <input name="url" required placeholder="https://www.youtube.com/watch?v=…" className={input} />
      <div className="flex flex-wrap gap-3">
        <select name="topic" required defaultValue="" className={input}>
          <option value="" disabled>Topic</option>
          {topics.map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
        </select>
        <select name="format" required defaultValue="" className={input}>
          <option value="" disabled>Format</option>
          {formats.map((f) => <option key={f.slug} value={f.slug}>{f.name}</option>)}
        </select>
        <input name="reason" maxLength={140} placeholder="Why it’s peak (optional)" className={`${input} flex-1`} />
      </div>
      <div className="flex items-center gap-3">
        <button disabled={pending} className="rounded-full bg-zinc-900 px-5 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-white dark:text-zinc-900">
          {pending ? "Adding…" : "Add to site"}
        </button>
        {state.error && <p className="text-sm text-rose-600">{state.error}</p>}
        {state.added && <p className="text-sm text-emerald-600">Added “{state.added}”.</p>}
      </div>
    </form>
  );
}
