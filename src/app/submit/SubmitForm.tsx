"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { formatDuration } from "@/lib/format";
import type { Taxon } from "@/lib/types";
import { confirmSubmission, previewSubmission, type Preview } from "./actions";

const input = "w-full rounded-xl border border-zinc-300 bg-transparent px-4 py-2.5 dark:border-zinc-700";

export function SubmitForm({ topics, formats, initialUrl }: { topics: Taxon[]; formats: Taxon[]; initialUrl: string }) {
  const [url, setUrl] = useState(initialUrl);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [reason, setReason] = useState("");
  const [topic, setTopic] = useState("");
  const [format, setFormat] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  const runCheck = (link: string) => {
    setError(null);
    startTransition(async () => {
      const res = await previewSubmission(link);
      if ("error" in res) return setError(res.error);
      setPreview(res.preview);
      setTopic(res.preview.suggestedTopic ?? "");
      setFormat(res.preview.suggestedFormat ?? "");
    });
  };
  const check = (e: React.FormEvent) => {
    e.preventDefault();
    runCheck(url);
  };

  // Arrived from the iPhone Shortcut or a shared link: look the video up right away.
  const autoChecked = useRef(false);
  useEffect(() => {
    if (initialUrl && !autoChecked.current) {
      autoChecked.current = true;
      runCheck(initialUrl);
    }
  }, [initialUrl]);

  const paste = async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) return setError("Your clipboard is empty. Copy a YouTube link first.");
      setUrl(text);
      setPreview(null);
      runCheck(text);
    } catch {
      setError("Couldn’t read the clipboard. Long-press the box and choose Paste.");
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!preview) return;
    setError(null);
    startTransition(async () => {
      const res = await confirmSubmission({ videoId: preview.id, reason, topic, format });
      if (res.error) setError(res.error);
      else setDone(true);
    });
  };

  if (done && preview) {
    return (
      <div className="rounded-xl bg-emerald-50 p-6 dark:bg-emerald-950">
        <p className="font-semibold text-emerald-900 dark:text-emerald-100">Submitted! “{preview.title}” is now in the Vote queue.</p>
        <p className="mt-1 text-sm text-emerald-800 dark:text-emerald-200">
          Track it on <Link href={`/v/${preview.id}`} className="underline">its page</Link>. You get 10 curator points if it’s approved.
        </p>
        <button
          className="mt-4 text-sm font-medium underline"
          onClick={() => { setDone(false); setPreview(null); setUrl(""); setReason(""); }}
        >
          Submit another
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={check} className="flex flex-wrap gap-2 sm:flex-nowrap">
        <input
          className={`${input} basis-full sm:basis-auto`}
          value={url}
          onChange={(e) => { setUrl(e.target.value); setPreview(null); }}
          placeholder="https://www.youtube.com/watch?v=…"
          required
        />
        {!url && (
          <button type="button" onClick={paste} className="flex-1 shrink-0 rounded-full border border-zinc-300 px-4 py-2.5 font-medium sm:flex-none sm:py-0 dark:border-zinc-700">
            Paste
          </button>
        )}
        <button disabled={pending} className="flex-1 shrink-0 rounded-full bg-zinc-900 px-5 py-2.5 font-medium text-white disabled:opacity-50 sm:flex-none sm:py-0 dark:bg-white dark:text-zinc-900">
          {pending && !preview ? "Checking…" : "Check"}
        </button>
      </form>

      {preview && (
        <form onSubmit={submit} className="flex flex-col gap-5">
          <div className="flex gap-4">
            {preview.thumbnailUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview.thumbnailUrl} alt="" className="aspect-video w-32 shrink-0 sm:w-48 rounded-lg object-cover" />
            )}
            <div>
              <p className="font-semibold">{preview.title}</p>
              <p className="text-sm text-zinc-500">{preview.channelTitle} · {formatDuration(preview.durationSeconds)}</p>
            </div>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="font-medium">Why it’s here</span>
            <input
              className={input}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={140}
              minLength={5}
              required
              placeholder="One line on why this is worth someone’s time"
            />
            <span className="text-xs text-zinc-500">{reason.length}/140 · Shown on the video once it’s approved.</span>
          </label>
          <div className="grid grid-cols-2 gap-4">
            <label className="flex flex-col gap-1.5">
              <span className="font-medium">Topic</span>
              <select className={input} value={topic} onChange={(e) => setTopic(e.target.value)} required>
                <option value="">Choose…</option>
                {topics.map((t) => <option key={t.slug} value={t.slug}>{t.name}</option>)}
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="font-medium">Format</span>
              <select className={input} value={format} onChange={(e) => setFormat(e.target.value)} required>
                <option value="">Choose…</option>
                {formats.map((f) => <option key={f.slug} value={f.slug}>{f.name}</option>)}
              </select>
            </label>
          </div>
          {(preview.suggestedTopic || preview.suggestedFormat) && (
            <p className="-mt-3 text-xs text-zinc-500">Suggested from the title and description. Voters can fix it too.</p>
          )}
          <button disabled={pending} className="self-start rounded-full bg-red-600 px-6 py-2.5 font-semibold text-white disabled:opacity-50">
            {pending ? "Submitting…" : "Submit for voting"}
          </button>
        </form>
      )}
      {error && <p className="text-sm text-rose-600">{error}</p>}
    </div>
  );
}
