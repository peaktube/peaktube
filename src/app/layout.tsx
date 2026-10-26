import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Geist } from "next/font/google";
import { getViewer } from "@/lib/queries";
import { BottomTabs, MenuButton } from "@/components/MobileNav";
import { signOut } from "./actions";
import "./globals.css";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

// Every page reads the signed-in user, so nothing is prerendered.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Peak Tube",
  description: "The best videos on YouTube, picked and voted on by the community.",
  // Absolute base for share images; switch to the custom domain once it is connected.
  metadataBase: new URL("https://peaktube.claude-bots-relay.workers.dev"),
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

const menuItem = "rounded-lg px-3 py-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800";

const NAV = [
  { href: "/", label: "Home" },
  { href: "/trending", label: "Trending" },
  { href: "/topics", label: "Topics" },
  { href: "/vote", label: "Vote" },
  { href: "/submit", label: "Submit" },
  { href: "/leaderboard", label: "Leaderboard" },
];

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const viewer = await getViewer();
  return (
    <html lang="en">
      <body className={`${geist.variable} antialiased`}>
        <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white/90 pt-[env(safe-area-inset-top)] backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/90">
          <div className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-3">
            <Link href="/" className="flex shrink-0 items-center gap-2 text-lg font-black tracking-tight">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/logo-mark.webp" alt="" width={32} height={32} className="rounded-lg" />
              Peak Tube
            </Link>
            <nav className="hidden flex-1 gap-1 overflow-x-auto text-sm sm:flex">
              {NAV.map((n) => (
                <Link key={n.href} href={n.href} className="shrink-0 rounded-md px-2.5 py-1.5 font-medium text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white">
                  {n.label}
                </Link>
              ))}
            </nav>
            <div className="flex-1 sm:hidden" />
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
                  <MenuButton label={viewer.username ? `@${viewer.username}` : "Menu"}>
                    {viewer.username && <Link href={`/u/${viewer.username}`} className={menuItem}>Your profile</Link>}
                    <Link href="/watch-later" className={menuItem}>Watch Later</Link>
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
