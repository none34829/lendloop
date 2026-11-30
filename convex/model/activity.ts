import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import type { LoanEvent } from "../lib/constants";

export type ActivityItem =
  | {
      kind: "notification";
      event: LoanEvent;
      audience: "owner" | "borrower";
      status: "pending" | "delivered" | "failed" | "skipped";
      at: number;
      detail?: string;
    }
  | {
      kind: "reminder";
      status: "sent" | "failed";
      at: number;
      detail?: string;
    };

/** Automation history for a loan, newest first: what n8n sent, and when. */
export async function loanActivity(
  ctx: QueryCtx,
  loan: { _id: Id<"loans">; ownerId: Id<"users"> },
  limit = 6,
): Promise<ActivityItem[]> {
  const [notifications, reminders] = await Promise.all([
    ctx.db
      .query("notifications")
      .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
      .collect(),
    ctx.db
      .query("reminders")
      .withIndex("by_loan", (q) => q.eq("loanId", loan._id))
      .collect(),
  ]);

  const items: ActivityItem[] = [
    ...notifications.map((n): ActivityItem => ({
      kind: "notification",
      event: n.event,
      audience: n.recipientId === loan.ownerId ? "owner" : "borrower",
      status: n.status,
      at: n.settledAt ?? n._creationTime,
      detail: n.status === "delivered" ? undefined : n.lastError,
    })),
    ...reminders.map((r): ActivityItem => ({
      kind: "reminder",
      status: r.status,
      at: r.updatedAt,
      detail: r.error,
    })),
  ];

  return items.sort((a, b) => b.at - a.at).slice(0, limit);
}
