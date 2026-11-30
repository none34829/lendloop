"use client";

import { useQuery } from "convex/react";
import { PackageOpen, Search, SearchX, X } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/convex/_generated/api";
import { CATEGORIES, type Category } from "@/convex/lib/constants";
import { EmptyState, PageHeader } from "@/components/layout";
import { CategoryIcon } from "@/components/tools/category";
import { ToolCard } from "@/components/tools/tool-card";
import { ToolFormDialog } from "@/components/tools/tool-form-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton, Switch } from "@/components/ui/misc";
import { cn, plural } from "@/lib/utils";

const isCategory = (value: string | null): value is Category =>
  CATEGORIES.some((c) => c.value === value);

export function Board() {
  const pathname = usePathname();
  const params = useSearchParams();

  const category = isCategory(params.get("category"))
    ? (params.get("category") as Category)
    : undefined;
  const search = params.get("q") ?? "";
  const onlyAvailable = params.get("available") === "1";
  const [draft, setDraft] = useState(search);
  const [term, setTerm] = useState(search.trim());

  function update(next: Record<string, string | undefined>) {
    const query = new URLSearchParams(params);
    for (const [key, value] of Object.entries(next)) {
      if (value) query.set(key, value);
      else query.delete(key);
    }
    const qs = query.toString();
    // History API rather than router.replace: it keeps the URL shareable without
    // triggering a navigation that could cancel a click on a result.
    window.history.replaceState(null, "", qs ? `${pathname}?${qs}` : pathname);
  }

  // The URL follows every keystroke immediately; only the query is debounced. A
  // delayed URL write would cancel a click on a result made in the meantime.
  function onSearch(value: string) {
    setDraft(value);
    update({ q: value || undefined });
  }

  useEffect(() => {
    if (draft.trim() === term) return;
    const timer = setTimeout(() => setTerm(draft.trim()), 250);
    return () => clearTimeout(timer);
  }, [draft, term]);

  // Keep the current results on screen while a new filter loads, so cards don't
  // turn into skeletons under the cursor.
  const live = useQuery(api.tools.list, { category, search: term || undefined });
  const [tools, setTools] = useState(live);
  if (live !== undefined && live !== tools) setTools(live);
  const refreshing = live === undefined && tools !== undefined;

  const shown =
    tools && onlyAvailable ? tools.filter((t) => t.availability.state === "available") : tools;
  const filtered = Boolean(category || term || onlyAvailable);

  return (
    <>
      <PageHeader
        eyebrow="The board"
        title="What the neighborhood is lending"
        description={
          tools
            ? `${plural(tools.filter((t) => t.availability.state === "available").length, "tool")} free to borrow right now.`
            : "Loading the shelf…"
        }
      />

      <div className="mb-8 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="relative flex-1">
            <span className="sr-only">Search the board</span>
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-3" />
            <input
              type="search"
              value={draft}
              onChange={(event) => onSearch(event.target.value)}
              placeholder="Search for a drill, a tent, a stand mixer…"
              className="h-11 w-full rounded-full border border-line-strong bg-surface pr-4 pl-10 text-[15px] shadow-card placeholder:text-ink-3 focus:border-cobalt focus:ring-4 focus:ring-cobalt/12 focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
          </label>
          <label className="flex h-11 cursor-pointer items-center gap-3 rounded-full border border-line-strong bg-surface px-4 text-sm shadow-card">
            <Switch
              checked={onlyAvailable}
              onCheckedChange={(on) => update({ available: on ? "1" : undefined })}
            />
            Available now
          </label>
        </div>

        <div className="-mx-5 flex [scrollbar-width:none] gap-2 overflow-x-auto px-5 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          <CategoryChip active={!category} onClick={() => update({ category: undefined })}>
            Everything
          </CategoryChip>
          {CATEGORIES.map((c) => (
            <CategoryChip
              key={c.value}
              active={category === c.value}
              onClick={() => update({ category: c.value })}
            >
              <CategoryIcon category={c.value} className="size-3.5" />
              {c.label}
            </CategoryChip>
          ))}
        </div>
      </div>

      {shown === undefined ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-56 rounded-2xl" />
          ))}
        </div>
      ) : shown.length === 0 ? (
        filtered ? (
          <EmptyState
            icon={SearchX}
            title="Nothing matches that"
            action={
              <Button
                variant="secondary"
                onClick={() => {
                  setDraft("");
                  setTerm("");
                  update({ q: undefined, category: undefined, available: undefined });
                }}
              >
                <X />
                Clear filters
              </Button>
            }
          >
            Try another category, or ask around. Someone on your street probably has one.
          </EmptyState>
        ) : (
          <EmptyState
            icon={PackageOpen}
            title="The shelf is empty"
            action={<ToolFormDialog trigger={<Button>List the first tool</Button>} />}
          >
            Nobody has listed anything yet. Start it off with something from your own shed.
          </EmptyState>
        )
      ) : (
        <div
          aria-busy={refreshing}
          className={cn(
            "grid gap-4 transition-opacity sm:grid-cols-2 lg:grid-cols-3",
            refreshing && "opacity-60",
          )}
        >
          {shown.map((tool) => (
            <ToolCard key={tool._id} tool={tool} />
          ))}
        </div>
      )}
    </>
  );
}

function CategoryChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors",
        active
          ? "border-ink bg-ink text-paper"
          : "border-line-strong bg-surface text-ink-2 hover:border-ink-3 hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}
