import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

export type Availability =
  | { state: "available"; nextBookingStart?: string }
  | { state: "on_loan"; until: string }
  | { state: "overdue"; dueSince: string };

export async function approvedLoans(ctx: QueryCtx, toolId: Id<"tools">) {
  const loans = await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", "approved"))
    .collect();
  return loans.sort((a, b) => a.startDate.localeCompare(b.startDate));
}

/** Expects approved loans sorted by start date. */
export function availabilityFrom(approved: Doc<"loans">[], today: string): Availability {
  const current = approved.find((loan) => loan.startDate <= today);
  if (current) {
    return current.endDate < today
      ? { state: "overdue", dueSince: current.endDate }
      : { state: "on_loan", until: current.endDate };
  }
  const next = approved.find((loan) => loan.startDate > today);
  return next ? { state: "available", nextBookingStart: next.startDate } : { state: "available" };
}
