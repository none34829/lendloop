import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { notify } from "../automation/notifications";
import { LIMITS } from "../lib/constants";
import {
  addDays,
  daysBetween,
  isIsoDate,
  rangesOverlap,
  todayUtc,
  type DateRange,
} from "../lib/dates";
import { fail } from "../lib/errors";

export async function loansWithStatus(
  ctx: QueryCtx,
  toolId: Id<"tools">,
  status: Doc<"loans">["status"],
) {
  return await ctx.db
    .query("loans")
    .withIndex("by_tool_status", (q) => q.eq("toolId", toolId).eq("status", status))
    .collect();
}

export function assertBookableRange(range: DateRange, today = todayUtc()) {
  const { startDate, endDate } = range;
  if (!isIsoDate(startDate) || !isIsoDate(endDate)) fail("INVALID", "Pick valid dates.");
  if (startDate < today) fail("INVALID", "The start date has already passed.");
  if (endDate < startDate) fail("INVALID", "The return date must be on or after the start date.");
  if (daysBetween(startDate, endDate) + 1 > LIMITS.loanLengthDays) {
    fail("INVALID", `Loans can be at most ${LIMITS.loanLengthDays} days.`);
  }
  if (startDate > addDays(today, LIMITS.bookingHorizonDays)) {
    fail("INVALID", `You can book up to ${LIMITS.bookingHorizonDays} days ahead.`);
  }
}

export function findOverlap(range: DateRange, loans: Doc<"loans">[]) {
  return loans.find((loan) => rangesOverlap(range, loan));
}

/** A loan is "out" from its start date until the owner marks it returned. */
export function isOut(loan: Doc<"loans">, today = todayUtc()) {
  return loan.status === "approved" && loan.startDate <= today;
}

export function isOverdue(loan: Doc<"loans">, today = todayUtc()) {
  return loan.status === "approved" && loan.endDate < today;
}

/**
 * Used when a listing goes away: pending requests are declined and future
 * bookings cancelled, and each borrower is told why. Loans already out are left
 * alone; the tool still has to come back.
 */
export async function closeOpenLoans(ctx: MutationCtx, toolId: Id<"tools">, reason: string) {
  const now = Date.now();
  const today = todayUtc();

  for (const loan of await loansWithStatus(ctx, toolId, "pending")) {
    await ctx.db.patch(loan._id, { status: "declined", decidedAt: now, closedReason: reason });
    await notify(ctx, loan, "loan.declined", "borrower", reason);
  }

  for (const loan of await loansWithStatus(ctx, toolId, "approved")) {
    if (isOut(loan, today)) continue;
    await ctx.db.patch(loan._id, { status: "cancelled", cancelledAt: now, closedReason: reason });
    await notify(ctx, loan, "loan.cancelled", "borrower", reason);
  }
}
