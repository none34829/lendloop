"use client";

import { useQuery } from "convex/react";
import { useState } from "react";
import { api } from "@/convex/_generated/api";
import { TrustedBadge } from "@/components/neighbor";
import { Stamp, type StampTone } from "@/components/stamp";
import { CategoryIcon } from "@/components/tools/category";
import { dayCount, formatRange } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { Cell, Empty, Person, Table, TableSkeleton } from "./table";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "active", label: "Approved" },
  { value: "overdue", label: "Overdue" },
  { value: "closed", label: "Closed" },
] as const;

type Filter = (typeof FILTERS)[number]["value"];

function statusOf(loan: { status: string; isOverdue: boolean; isOut: boolean }): {
  tone: StampTone;
  label: string;
} {
  if (loan.status === "approved") {
    if (loan.isOverdue) return { tone: "brick", label: "Overdue" };
    return loan.isOut ? { tone: "amber", label: "Out" } : { tone: "moss", label: "Booked" };
  }
  if (loan.status === "pending") return { tone: "cobalt", label: "Pending" };
  return { tone: "muted", label: loan.status };
}

export function LoansPanel() {
  const [filter, setFilter] = useState<Filter>("all");
  const loans = useQuery(api.admin.loans, { filter });

  return (
    <div>
      <div role="radiogroup" aria-label="Filter loans" className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            role="radio"
            aria-checked={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={cn(
              "h-8 rounded-full border px-3 text-[13px] transition-colors",
              filter === f.value
                ? "border-ink bg-ink text-paper"
                : "border-line-strong bg-surface text-ink-2 hover:text-ink",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loans === undefined ? (
        <TableSkeleton />
      ) : loans.length === 0 ? (
        <Empty>No loans match this filter.</Empty>
      ) : (
        <Table head={["Tool", "Lender", "Borrower", "Dates", "Status"]}>
          {loans.map((loan) => {
            const status = statusOf(loan);
            return (
              <tr key={loan._id} className={cn(loan.isOverdue && "bg-brick-soft/40")}>
                <Cell>
                  <span className="flex items-center gap-2 font-medium">
                    <CategoryIcon category={loan.tool.category} className="text-ink-3" />
                    {loan.tool.name}
                  </span>
                </Cell>
                <Cell>
                  <Person
                    name={loan.owner.name}
                    email={loan.owner.email}
                    badge={loan.owner.isTrusted && <TrustedBadge />}
                  />
                </Cell>
                <Cell>
                  <Person name={loan.borrower.name} email={loan.borrower.email} />
                </Cell>
                <Cell className="whitespace-nowrap">
                  {formatRange(loan.startDate, loan.endDate)}
                  <span className="block text-[13px] text-ink-3">
                    {dayCount(loan.startDate, loan.endDate)}
                  </span>
                </Cell>
                <Cell>
                  <Stamp tone={status.tone}>{status.label}</Stamp>
                </Cell>
              </tr>
            );
          })}
        </Table>
      )}
    </div>
  );
}
