import Link from "next/link";

// Link-based tabs that set one search param while keeping the others.
export function Tabs({
  param,
  options,
  current,
  params,
  basePath,
}: {
  param: string;
  options: { value: string | undefined; label: string }[];
  current: string | undefined;
  params: Record<string, string | undefined>;
  basePath: string;
}) {
  return (
    <div className="no-scrollbar flex max-w-full gap-1 overflow-x-auto sm:flex-wrap">
      {options.map((o) => {
        const next = new URLSearchParams();
        for (const [k, v] of Object.entries({ ...params, [param]: o.value })) if (v) next.set(k, v);
        const qs = next.toString();
        const active = o.value === current;
        return (
          <Link
            key={o.label}
            href={qs ? `${basePath}?${qs}` : basePath}
            className={`shrink-0 rounded-full px-3 py-1.5 text-sm sm:py-1 font-medium transition ${
              active
                ? "bg-zinc-900 text-white dark:bg-white dark:text-zinc-900"
                : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300 dark:hover:bg-zinc-700"
            }`}
          >
            {o.label}
          </Link>
        );
      })}
    </div>
  );
}

export const LENGTH_OPTIONS = [
  { value: undefined, label: "Any length" },
  { value: "short", label: "Under 15 min" },
  { value: "medium", label: "15–45 min" },
  { value: "long", label: "Long watch" },
];
