"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { createCollection, toggleInCollection } from "@/app/collections/actions";

export type MyCollection = { id: number; title: string; has: boolean };

// "Save" menu on a video: tick your collections, or start a new one with this video in it.
export function SaveToCollection({ videoId, initial }: { videoId: string; initial: MyCollection[] }) {
  const [lists, setLists] = useState(initial);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const saved = lists.some((l) => l.has);

  const toggle = (id: number) =>
    startTransition(async () => {
      const has = await toggleInCollection(id, videoId);
      setLists((ls) => ls.map((l) => (l.id === id ? { ...l, has } : l)));
    });

  const create = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const res = await createCollection(name, videoId);
      if (res.error || !res.id) return setError(res.error ?? "Couldn’t create it.");
      setLists((ls) => [{ id: res.id!, title: name.trim(), has: true }, ...ls]);
      setName("");
    });
  };

  return (
    <details className="relative">
      <summary className="cursor-pointer list-none rounded-full border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800">
        {saved ? "✓ Saved" : "Save to…"}
      </summary>
      <div className="fixed inset-x-4 bottom-24 z-40 flex flex-col gap-1 rounded-xl border border-zinc-200 bg-white p-2 shadow-lg sm:absolute sm:inset-x-auto sm:bottom-auto sm:mt-2 sm:w-72 dark:border-zinc-700 dark:bg-zinc-900">
        <p className="px-2 pb-1 text-xs font-semibold uppercase tracking-wide text-zinc-500">Your collections</p>
        {lists.length === 0 && <p className="px-2 py-1 text-sm text-zinc-500">None yet. Start one below.</p>}
        <div className="flex max-h-60 flex-col overflow-y-auto">
          {lists.map((l) => (
            <label key={l.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800">
              <input type="checkbox" checked={l.has} disabled={pending} onChange={() => toggle(l.id)} className="h-4 w-4 accent-red-600" />
              <span className="truncate">{l.title}</span>
            </label>
          ))}
        </div>
        <form onSubmit={create} className="mt-1 flex gap-2 border-t border-zinc-200 pt-2 dark:border-zinc-700">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={80}
            placeholder="New collection…"
            className="min-w-0 flex-1 rounded-lg border border-zinc-300 bg-transparent px-3 py-1.5 text-sm dark:border-zinc-700"
          />
          <button disabled={pending || name.trim().length < 2} className="shrink-0 rounded-lg bg-zinc-900 px-3 text-sm font-medium text-white disabled:opacity-40 dark:bg-white dark:text-zinc-900">
            Add
          </button>
        </form>
        {error && <p className="px-2 text-xs text-rose-600">{error}</p>}
        <Link href="/collections" className="px-2 pt-1 text-xs text-zinc-500 hover:underline">See all collections</Link>
      </div>
    </details>
  );
}
