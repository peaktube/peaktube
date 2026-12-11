import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Geist } from "next/font/google";
import { getViewer } from "@/lib/queries";
import { createClient } from "@/lib/supabase/server";
import { BottomTabs, MenuButton } from "@/components/MobileNav";
import { signOut } from "./actions";
import "./globals.css";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

// Every page reads the signed-in user, so nothing is prerendered.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Peak Tube",
  description: "The best videos on YouTube, picked and voted on by the community.",
  // Absolute base for share images: the free pages.dev address that forwards to the Worker.
  metadataBase: new URL("https://peaktube.pages.dev"),
  openGraph: { images: "/og.jpg" },
  manifest: "/manifest.webmanifest",
  icons: { apple: "/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Peak Tube", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#09090b" },
  ],
};

const iconBtn = "relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800";
const svg = (d: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden>
    <path d={d} />
  </svg>
);

const menuItem = "rounded-lg px-3 py-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/trending", label: "Trending" },
  { href: "/topics", label: "Topics" },
  { href: "/vote", label: "Vote" },
  { href: "/submit", label: "Submit" },
  { href: "/collections", label: "Collections" },
  { href: "/leaderboard", label: "Leaderboard" },
];

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const viewer = await getViewer();
  let unread = 0;
  if (viewer) {
    const supabase = await createClient();
    const { count } = await supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", viewer.id).is("read_at", null);
    unread = count ?? 0;
  }
  return (
    <html lang="en">
      <body className={`${geist.variable} overflow-x-clip antialiased`}>
        <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white/90 pt-[env(safe-area-inset-top)] backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
          <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:gap-6">
            <Link href="/" className="flex shrink-0 items-center gap-2 text-lg font-black tracking-tight">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo-mark.webp" alt="" width={32} height={32} className="rounded-lg" />
              Peak Tube
            </Link>
            <nav className="hidden flex-1 gap-1 overflow-x-auto text-sm sm:flex">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} prefetch className="shrink-0 rounded-md px-2.5 py-1.5 font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white">
                  {n.label}
                </Link>
              ))}
            </nav>
            <div className="flex-1 sm:hidden" />
            <div className="-mx-1 flex shrink-0 items-center">
              <Link href="/search" aria-label="Search" className={iconBtn}>
                {svg("M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM21 21l-4.35-4.35")}
              </Link>
              {viewer && (
                <Link href="/notifications" aria-label={unread ? `${unread} new notifications` : "Notifications"} className={iconBtn}>
                  {svg("M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0")}
                  {unread > 0 && (
                    <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                      {unread > 9 ? "9+" : unread}
                    </span>
                  )}
                </Link>
              )}
            </div>
            {viewer ? (
              <>
                <div className="hidden shrink-0 items-center gap-3 text-sm lg:flex">
                  {viewer.isAdmin && (
                    <Link href="/admin" className="font-medium text-red-600 hover:underline">Admin</Link>
                  )}
                  <Link href="/watch-later" className="text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white">Watch Later</Link>
                  {viewer.username && (
                    <Link href={`/u/${viewer.username}`} className="font-medium hover:underline">@{viewer.username}</Link>
                  )}
                  <Link href="/settings" className="text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white">Settings</Link>
                  <form action={signOut}>
                    <button className="text-zinc-500 hover:text-zinc-900 dark:hover:text-white">Sign out</button>
                  </form>
                </div>
                <div className="shrink-0 lg:hidden">
                  <MenuButton
                    label={
                      <>
                        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-red-600 text-sm font-bold uppercase text-white sm:hidden">
                          {viewer.username?.[0] ?? "?"}
                        </span>
                        <span className="hidden max-w-36 truncate sm:inline">{viewer.username ? `@${viewer.username}` : "Menu"}</span>
                      </>
                    }
                  >
                    {viewer.username && <Link href={`/u/${viewer.username}`} className={menuItem}>Your profile</Link>}
                    <Link href="/watch-later" className={menuItem}>Watch Later</Link>
                    <Link href="/collections" className={`${menuItem} sm:hidden`}>Collections</Link>
                    <Link href="/share" className={`${menuItem} sm:hidden`}>Share from YouTube app</Link>
                    <Link href="/leaderboard" className={`${menuItem} sm:hidden`}>Leaderboard</Link>
                    <Link href="/settings" className={menuItem}>Settings</Link>
                    {viewer.isAdmin && <Link href="/admin" className={`${menuItem} text-red-600`}>Admin</Link>}
                    <form action={signOut}>
                      <button className={`${menuItem} w-full text-zinc-500`}>Sign out</button>
                    </form>
                  </MenuButton>
                </div>
              </>
            ) : (
              <Link href="/login" className="shrink-0 rounded-full bg-zinc-900 px-4 py-1.5 text-sm font-medium text-white dark:bg-white dark:text-zinc-900">
                Sign in
              </Link>
            )}
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] pt-5 sm:py-8">{children}</main>
        <BottomTabs />
      </body>
    </html>
  );
}
