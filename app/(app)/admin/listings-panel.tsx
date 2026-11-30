"use client";

import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { LIMITS, categoryLabel } from "@/convex/lib/constants";
import { TrustedBadge } from "@/components/neighbor";
import { AvailabilityStamp } from "@/components/stamp";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Counter, Field, Textarea } from "@/components/ui/form";
import { useAction } from "@/lib/use-action";
import { Cell, Empty, Person, Table, TableSkeleton } from "./table";

type Listing = FunctionReturnType<typeof api.admin.listings>[number];

export function ListingsPanel() {
  const listings = useQuery(api.admin.listings);

  if (listings === undefined) return <TableSkeleton />;
  if (listings.length === 0) return <Empty>Nothing is listed right now.</Empty>;

  return (
    <Table head={["Listing", "Owner", "Status", ""]}>
      {listings.map((listing) => (
        <tr key={listing._id}>
          <Cell className="max-w-sm">
            <p className="font-medium">{listing.name}</p>
            <p className="line-clamp-1 text-[13px] text-ink-3">
              {categoryLabel(listing.category)} · {listing.description}
            </p>
          </Cell>
          <Cell>
            <Person
              name={listing.owner.name}
              email={listing.owner.email}
              badge={listing.owner.isTrusted && <TrustedBadge />}
            />
          </Cell>
          <Cell>
            <AvailabilityStamp availability={listing.availability} />
          </Cell>
          <Cell className="text-right">
            <RemoveListing listing={listing} />
          </Cell>
        </tr>
      ))}
    </Table>
  );
}

function RemoveListing({ listing }: { listing: Listing }) {
  const remove = useMutation(api.admin.removeListing);
  const { run } = useAction();
  const [reason, setReason] = useState("");
  const { min, max } = LIMITS.removalReason;
  const valid = reason.trim().length >= min && reason.trim().length <= max;

  return (
    <ConfirmDialog
      title={`Remove "${listing.name}"?`}
      description={`It comes off the board for everyone. Open requests are declined, and those borrowers see your reason.`}
      confirmLabel="Remove listing"
      tone="danger"
      onConfirm={async () => {
        if (!valid) return false;
        const result = await run(
          "remove",
          () => remove({ toolId: listing._id, reason }),
          `Removed "${listing.name}".`,
        );
        if (result.ok) setReason("");
        return result.ok;
      }}
      trigger={
        <Button size="sm" variant="danger-ghost">
          Remove
        </Button>
      }
    >
      <Field
        label="Reason"
        htmlFor={`reason-${listing._id}`}
        className="mt-5"
        hint="Shared with anyone whose request gets closed."
        aside={<Counter value={reason.length} max={max} />}
      >
        <Textarea
          id={`reason-${listing._id}`}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Unsafe wiring, duplicate listing, not a tool…"
          className="min-h-20"
        />
      </Field>
    </ConfirmDialog>
  );
}
