import type { FunctionReturnType } from "convex/server";
import Link from "next/link";
import type { ReactNode } from "react";
import type { api } from "@/convex/_generated/api";
import { Avatar, NeighborName } from "@/components/neighbor";
import { Stamp, type StampTone } from "@/components/stamp";
import { CategoryIcon } from "@/components/tools/category";
import { dayCount, formatRange, shortDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { ActivityFeed } from "./activity";

export type Loan = FunctionReturnType<typeof api.loans.mine>[number];
type Perspective = "owner" | "borrower";

export function loanStatus(
  loan: Loan,
  perspective: Perspective,
): { tone: StampTone; label: string } {
  switch (loan.status) {
    case "pending":
      return perspective === "owner"
        ? { tone: "cobalt", label: "Needs an answer" }
        : { tone: "cobalt", label: `Waiting on ${loan.owner.firstName}` };
    case "approved":
      if (loan.isOverdue)
        return { tone: "brick", label: `Overdue since ${shortDay(loan.endDate)}` };
      if (loan.isOut) return { tone: "amber", label: `Out · due ${shortDay(loan.endDate)}` };
      return { tone: "moss", label: `Booked · from ${shortDay(loan.startDate)}` };
    case "returned":
      return { tone: "muted", label: "Returned" };
    case "declined":
      return { tone: "muted", label: "Declined" };
    case "cancelled":
      return { tone: "muted", label: "Cancelled" };
  }
}

export function LoanCard({
  loan,
  perspective,
  actions,
  notice,
}: {
  loan: Loan;
  perspective: Perspective;
  actions?: ReactNode;
  notice?: ReactNode;
}) {
  const other = perspective === "owner" ? loan.borrower : loan.owner;
  const status = loanStatus(loan, perspective);
  const closed =
    loan.status === "declined" || loan.status === "cancelled" || loan.status === "returned";

  return (
    <article
      className={cn(
        "rounded-2xl border bg-surface p-5 shadow-card",
        loan.isOverdue ? "border-brick/35" : "border-line",
        closed && "bg-surface/60 shadow-none",
      )}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-sunken text-ink-2">
          <CategoryIcon category={loan.tool.category} className="size-5" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
            <div className="min-w-0">
              {loan.tool.isListed ? (
                <Link
                  href={`/tools/${loan.tool._id}`}
                  className="font-display text-lg font-semibold tracking-tight hover:underline"
                >
                  {loan.tool.name}
                </Link>
              ) : (
                <span className="font-display text-lg font-semibold tracking-tight">
                  {loan.tool.name}
                </span>
              )}
              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-sm text-ink-2">
                <span className="inline-flex items-center gap-1.5">
                  {perspective === "borrower"
                    ? "From"
                    : loan.status === "approved" || loan.status === "returned"
                      ? "Borrowed by"
                      : "Requested by"}
                  <Avatar id={other._id} name={other.firstName} className="size-5 text-[10px]" />
                  <NeighborName neighbor={other} />
                </span>
                <span aria-hidden className="text-ink-3">
                  ·
                </span>
                <span className="tabular">{formatRange(loan.startDate, loan.endDate)}</span>
                <span className="text-ink-3">({dayCount(loan.startDate, loan.endDate)})</span>
              </p>
            </div>
            <Stamp tone={status.tone}>{status.label}</Stamp>
          </div>

          {loan.note && (
            <blockquote className="mt-3 border-l-2 border-line-strong pl-3 text-[15px] text-ink-2 italic">
              &ldquo;{loan.note}&rdquo;
            </blockquote>
          )}
          {loan.closedReason && <p className="mt-3 text-sm text-ink-3">{loan.closedReason}</p>}
          {notice}

          {(loan.activity.length > 0 || actions) && (
            <div className="mt-4 flex flex-col gap-3 border-t border-dashed border-line-strong pt-4 sm:flex-row sm:items-end sm:justify-between">
              <ActivityFeed
                items={loan.activity}
                perspective={perspective}
                names={{ owner: loan.owner.firstName, borrower: loan.borrower.firstName }}
              />
              {actions && <div className="flex shrink-0 flex-wrap gap-2 sm:ml-auto">{actions}</div>}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
