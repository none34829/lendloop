"use client";

import { useMutation, useQuery } from "convex/react";
import { Ellipsis, Eye, Inbox, Package, Pencil, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { conditionLabel } from "@/convex/lib/constants";
import { EmptyState, PageHeader } from "@/components/layout";
import { AvailabilityStamp } from "@/components/stamp";
import { CategoryTag } from "@/components/tools/category";
import { ToolFormDialog } from "@/components/tools/tool-form-dialog";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { Skeleton } from "@/components/ui/misc";
import { useAction } from "@/lib/use-action";
import { plural } from "@/lib/utils";

export default function ListingsPage() {
  const tools = useQuery(api.tools.mine);

  return (
    <>
      <PageHeader
        eyebrow="My listings"
        title="Your corner of the shelf"
        description="What you're lending, who's waiting, and what's booked."
      />

      {tools === undefined ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-48 rounded-2xl" />
          ))}
        </div>
      ) : tools.length === 0 ? (
        <EmptyState
          icon={Package}
          title="Nothing listed yet"
          action={<ToolFormDialog trigger={<Button>List your first tool</Button>} />}
        >
          Think of the drill you used once last year, or the tent in the loft. Someone nearby needs
          it this weekend.
        </EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {tools.map((tool) => (
            <ListingCard key={tool._id} tool={tool} />
          ))}
        </div>
      )}
    </>
  );
}

type Listing = FunctionReturnType<typeof api.tools.mine>[number];

function ListingCard({ tool }: { tool: Listing }) {
  const remove = useMutation(api.tools.remove);
  const { run } = useAction();
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);

  return (
    <article className="flex flex-col rounded-2xl border border-line bg-surface p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <CategoryTag category={tool.category} />
        <Menu>
          <MenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="-mt-2 -mr-2"
              aria-label={`Options for ${tool.name}`}
            >
              <Ellipsis />
            </Button>
          </MenuTrigger>
          <MenuContent>
            <MenuItem asChild>
              <Link href={`/tools/${tool._id}`}>
                <Eye />
                View listing
              </Link>
            </MenuItem>
            <MenuItem onSelect={() => setEditing(true)}>
              <Pencil />
              Edit
            </MenuItem>
            <MenuItem tone="danger" onSelect={() => setRemoving(true)}>
              <Trash2 />
              Take it down
            </MenuItem>
          </MenuContent>
        </Menu>
      </div>

      <Link
        href={`/tools/${tool._id}`}
        className="mt-3 font-display text-[19px] font-semibold tracking-tight hover:underline"
      >
        {tool.name}
      </Link>
      <p className="mt-1 text-sm text-ink-3">{conditionLabel(tool.condition)}</p>

      <div className="mt-auto space-y-3 pt-5">
        {tool.pendingCount > 0 ? (
          <Link
            href="/incoming"
            className="flex items-center gap-2 rounded-lg bg-cobalt-soft px-3 py-2 text-sm font-medium text-cobalt hover:underline"
          >
            <Inbox className="size-4" />
            {plural(tool.pendingCount, "request")} to answer
          </Link>
        ) : (
          <p className="text-sm text-ink-3">
            {tool.heldBy
              ? `With ${tool.heldBy} right now`
              : tool.upcomingCount
                ? `${plural(tool.upcomingCount, "booking")} coming up`
                : "No requests right now"}
          </p>
        )}
        <div className="border-t border-dashed border-line-strong pt-4">
          <AvailabilityStamp availability={tool.availability} />
        </div>
      </div>

      <ToolFormDialog tool={tool} open={editing} onOpenChange={setEditing} />
      <ConfirmDialog
        open={removing}
        onOpenChange={setRemoving}
        title={`Take down the ${tool.name}?`}
        description="It disappears from the board. Anyone waiting on a request is told it's no longer available."
        confirmLabel="Take it down"
        tone="danger"
        onConfirm={async () =>
          (await run("remove", () => remove({ toolId: tool._id }), "Listing taken down.")).ok
        }
      />
    </article>
  );
}
