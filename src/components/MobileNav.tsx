"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6" aria-hidden>
    <path d={d} />
  </svg>
);

const TABS = [
  { href: "/", label: "Home", icon: icon("M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z") },
  { href: "/trending", label: "Trending", icon: icon("M3 17l6-6 4 4 8-8M15 7h6v6") },
  { href: "/vote", label: "Vote", icon: icon("M12 4l7 8h-4v8H9v-8H5z") },
  { href: "/submit", label: "Submit", icon: icon("M12 5v14M5 12h14") },
  { href: "/topics", label: "Topics", icon: icon("M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z") },
];

const isActive = (path: string, href: string) => (href === "/" ? path === "/" : path.startsWith(href));

// Fixed tab bar along the bottom of the screen on phones.
export function BottomTabs() {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden dark:border-zinc-800 dark:bg-zinc-950/95">
      <div className="grid grid-cols-5">
        {TABS.map((t) => (
          <Link
            key={t.href}
            href={t.href}
            prefetch
            className={`flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${
              isActive(path, t.href) ? "text-red-600" : "text-zinc-500 dark:text-zinc-400"
            }`}
          >
            {t.icon}
            {t.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}

// Dropdown for account links; closes itself after navigating.
export function MenuButton({ children, label }: { children: React.ReactNode; label: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const path = usePathname();
  useEffect(() => {
    if (ref.current) ref.current.open = false;
  }, [path]);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  return (
    <details ref={ref} className="relative">
      <summary aria-label="Account menu" className="flex cursor-pointer list-none items-center rounded-full text-sm font-medium sm:border sm:border-zinc-300 sm:px-3 sm:py-1.5 dark:sm:border-zinc-700 [&::-webkit-details-marker]:hidden">
        {label}
      </summary>
      <div className="absolute right-0 z-30 mt-2 flex w-52 flex-col rounded-xl border border-zinc-200 bg-white p-1 text-sm shadow-lg dark:border-zinc-700 dark:bg-zinc-900">
        {children}
      </div>
    </details>
  );
}
