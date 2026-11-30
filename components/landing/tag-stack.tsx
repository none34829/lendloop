"use client";

import { usePreloadedQuery, type Preloaded } from "convex/react";
import type { api } from "@/convex/_generated/api";
import type { Category } from "@/convex/lib/constants";
import { Stamp } from "@/components/stamp";
import { CategoryTag } from "@/components/tools/category";
import { cn } from "@/lib/utils";

const FALLBACK: { name: string; category: Category }[] = [
  { name: "Cordless drill driver", category: "power-tools" },
  { name: "Four-person tent", category: "camping" },
  { name: "Stand mixer", category: "kitchen" },
];

const PLACEMENT = [
  "left-0 top-[18%] -rotate-[6deg]",
  "right-0 top-0 rotate-[5deg]",
  "left-[16%] top-[50%] -rotate-[1.5deg]",
];

/** The hero illustration: real listings, hung like tags in a hardware store. */
export function TagStack({ preloaded }: { preloaded: Preloaded<typeof api.tools.listPublic> }) {
  const tools = usePreloadedQuery(preloaded);
  const tags = tools.length >= 3 ? tools.slice(0, 3) : FALLBACK;

  return (
    <div className="relative mx-auto h-[400px] w-full max-w-[520px] sm:h-[460px]" aria-hidden>
      {tags.map((tool, index) => (
        <div
          key={tool.name}
          className={cn(
            "absolute w-[240px] rounded-2xl border border-line bg-surface p-5 shadow-lift transition-transform duration-500 hover:rotate-0 sm:w-[272px]",
            PLACEMENT[index],
          )}
          style={{ zIndex: index + 1 }}
        >
          <span className="absolute top-5 right-5 size-3.5 rounded-full border border-line-strong bg-paper shadow-[inset_0_1px_2px_rgb(29_27_23/0.18)]" />
          <CategoryTag category={tool.category} className="pr-6" />
          <p className="mt-6 font-display text-[22px] leading-tight font-semibold tracking-tight">
            {tool.name}
          </p>
          <p className="mt-1 text-sm text-ink-3">from a neighbor nearby</p>
          <div className="mt-6 flex items-center justify-between border-t border-dashed border-line-strong pt-4">
            <span className="eyebrow text-ink-3">Lot {String(index + 1).padStart(3, "0")}</span>
            <Stamp tone="moss" className="-rotate-3">
              Available
            </Stamp>
          </div>
        </div>
      ))}
    </div>
  );
}
