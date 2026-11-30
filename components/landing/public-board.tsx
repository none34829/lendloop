"use client";

import { usePreloadedQuery, type Preloaded } from "convex/react";
import { PackageOpen } from "lucide-react";
import { useState } from "react";
import type { api } from "@/convex/_generated/api";
import { CATEGORIES, type Category, categoryLabel } from "@/convex/lib/constants";
import { EmptyState } from "@/components/layout";
import { CategoryIcon } from "@/components/tools/category";
import { cn, plural } from "@/lib/utils";

export function PublicBoard({ preloaded }: { preloaded: Preloaded<typeof api.tools.listPublic> }) {
  const tools = usePreloadedQuery(preloaded);
  const [category, setCategory] = useState<Category | null>(null);

  const counts = new Map<Category, number>();
  for (const tool of tools) counts.set(tool.category, (counts.get(tool.category) ?? 0) + 1);
  const shown = category ? tools.filter((tool) => tool.category === category) : tools;

  if (tools.length === 0) {
    return (
      <EmptyState icon={PackageOpen} title="The shelf is empty for now">
        Be the first on your street to list something.
      </EmptyState>
    );
  }

  return (
    <div>
      <div className="-mx-5 mb-6 flex [scrollbar-width:none] gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <Chip active={category === null} onClick={() => setCategory(null)} count={tools.length}>
          Everything
        </Chip>
        {CATEGORIES.filter((c) => counts.has(c.value)).map((c) => (
          <Chip
            key={c.value}
            active={category === c.value}
            onClick={() => setCategory(c.value)}
            count={counts.get(c.value)}
          >
            {c.label}
          </Chip>
        ))}
      </div>

      <ul
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
        aria-label={plural(shown.length, "available tool")}
      >
        {shown.map((tool) => (
          <li
            key={tool._id}
            className="flex items-center gap-3.5 rounded-xl border border-line bg-surface px-4 py-3.5 shadow-card"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-sunken text-ink-2">
              <CategoryIcon category={tool.category} className="size-[18px]" />
            </span>
            <span className="min-w-0">
              <span className="block truncate font-medium">{tool.name}</span>
              <span className="block text-[13px] text-ink-3">{categoryLabel(tool.category)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Chip({
  active,
  count,
  onClick,
  children,
}: {
  active: boolean;
  count?: number;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm transition-colors",
        active
          ? "border-ink bg-ink text-paper"
          : "border-line-strong bg-surface text-ink-2 hover:border-ink-3 hover:text-ink",
      )}
    >
      {children}
      {count !== undefined && (
        <span
          className={cn("font-mono text-[11px] tabular", active ? "text-paper/70" : "text-ink-3")}
        >
          {count}
        </span>
      )}
    </button>
  );
}
