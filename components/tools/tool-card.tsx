import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { Id } from "@/convex/_generated/dataModel";
import { type Category, type Condition, conditionLabel } from "@/convex/lib/constants";
import type { Availability } from "@/convex/model/availability";
import { Avatar, NeighborName } from "@/components/neighbor";
import { AvailabilityStamp } from "@/components/stamp";
import { CategoryTag } from "./category";

export type BoardTool = {
  _id: Id<"tools">;
  name: string;
  category: Category;
  condition: Condition;
  description: string;
  owner: { _id: Id<"users">; firstName: string; isTrusted: boolean };
  isMine: boolean;
  availability: Availability;
};

export function ToolCard({ tool }: { tool: BoardTool }) {
  return (
    <Link
      href={`/tools/${tool._id}`}
      className="group relative flex flex-col rounded-2xl border border-line bg-surface p-5 shadow-card transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-lift"
    >
      <div className="flex items-start justify-between gap-3">
        <CategoryTag category={tool.category} />
        <span
          aria-hidden
          className="mt-0.5 size-3 shrink-0 rounded-full border border-line-strong bg-paper shadow-[inset_0_1px_2px_rgb(29_27_23/0.18)]"
        />
      </div>
      <h3 className="mt-4 font-display text-[19px] leading-snug font-semibold tracking-tight">
        {tool.name}
      </h3>
      <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-ink-2">{tool.description}</p>

      <div className="mt-auto pt-5">
        <div className="flex items-center gap-2 text-[13px] text-ink-3">
          <Avatar id={tool.owner._id} name={tool.owner.firstName} className="size-6 text-[11px]" />
          <NeighborName neighbor={tool.owner} isYou={tool.isMine} className="text-[13px]" />
          <span aria-hidden>·</span>
          <span>{conditionLabel(tool.condition)}</span>
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-dashed border-line-strong pt-4">
          <AvailabilityStamp availability={tool.availability} />
          <span className="inline-flex items-center gap-1 text-sm font-medium text-cobalt opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
            {tool.isMine ? "Manage" : "Details"}
            <ArrowRight className="size-3.5" />
          </span>
        </div>
      </div>
    </Link>
  );
}
