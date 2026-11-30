"use client";

import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Stamp } from "@/components/stamp";
import { Switch } from "@/components/ui/misc";
import { useAction } from "@/lib/use-action";
import { Cell, Empty, Person, Table, TableSkeleton } from "./table";

export function MembersPanel() {
  const members = useQuery(api.admin.members);
  const setTrusted = useMutation(api.admin.setTrusted);
  const { run, isPending } = useAction();

  if (members === undefined) return <TableSkeleton />;
  if (members.length === 0) return <Empty>No members yet.</Empty>;

  return (
    <Table head={["Member", "Role", "Listings", "Lending", "Joined", "Trusted Lender"]}>
      {members.map((member) => (
        <tr key={member._id}>
          <Cell>
            <Person name={member.name} email={member.email} />
          </Cell>
          <Cell>
            {member.role === "admin" ? (
              <Stamp tone="cobalt">Admin</Stamp>
            ) : (
              <span className="text-ink-3">Member</span>
            )}
          </Cell>
          <Cell className="tabular">{member.listings}</Cell>
          <Cell className="whitespace-nowrap text-ink-2">
            <span className="tabular">{member.completedLoans}</span> returned
            {member.activeLoans > 0 && (
              <span className="block text-[13px] text-ink-3">
                <span className="tabular">{member.activeLoans}</span> active
              </span>
            )}
          </Cell>
          <Cell className="whitespace-nowrap text-ink-3">
            {new Date(member.joinedAt).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            })}
          </Cell>
          <Cell>
            <Switch
              checked={member.isTrusted}
              disabled={isPending(member._id)}
              aria-label={`Mark ${member.name} as a Trusted Lender`}
              onCheckedChange={(trusted) =>
                run(
                  member._id,
                  () => setTrusted({ userId: member._id, trusted }),
                  trusted
                    ? `${member.name} is now a Trusted Lender.`
                    : `${member.name} is no longer marked trusted.`,
                )
              }
            />
          </Cell>
        </tr>
      ))}
    </Table>
  );
}
