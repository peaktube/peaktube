import { redirect } from "next/navigation";
import { getTaxonomy, getViewer } from "@/lib/queries";
import { PreferencesForm } from "@/components/PreferencesForm";

export default async function Onboarding({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  if (viewer.onboarded) redirect(next?.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/");
  const { topics, formats } = await getTaxonomy();
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-8">
      <div>
        <h1 className="text-3xl font-black tracking-tight">Welcome to Peak Tube</h1>
        <p className="text-zinc-500">Pick what you’re into. You can change this any time.</p>
      </div>
      <PreferencesForm from="onboarding" username={viewer.username ?? ""} topics={topics} formats={formats} selectedTopics={[]} selectedFormats={formats.map((f) => f.slug)} next={next} />
    </div>
  );
}
