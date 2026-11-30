import { v } from "convex/values";
import type { Id } from "../_generated/dataModel";
import { internalMutation, internalQuery } from "../_generated/server";
import { daysBetween } from "../lib/dates";
import { reminderStatusValidator } from "../lib/validators";
import { createUserLoader } from "../model/people";
import { appUrl } from "./config";

const MAX_BATCH = 200;
export const REMINDER_KEY_PATTERN = /^overdue:([a-z0-9]+):(\d{4}-\d{2}-\d{2})$/;

/** One reminder per loan per day. Retries reuse the key, so they cannot double up. */
export const reminderKey = (loanId: Id<"loans">, forDate: string) => `overdue:${loanId}:${forDate}`;

export const listOverdue = internalQuery({
  args: { asOf: v.string() },
  handler: async (ctx, { asOf }) => {
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_status_end", (q) => q.eq("status", "approved").lt("endDate", asOf))
      .take(MAX_BATCH);

    const loadUser = createUserLoader(ctx);
    const due = [];
    for (const loan of loans) {
      const key = reminderKey(loan._id, asOf);
      const existing = await ctx.db
        .query("reminders")
        .withIndex("by_key", (q) => q.eq("key", key))
        .unique();
      if (existing?.status === "sent") continue;

      const [borrower, owner, tool] = await Promise.all([
        loadUser(loan.borrowerId),
        loadUser(loan.ownerId),
        ctx.db.get(loan.toolId),
      ]);
      if (!borrower?.email || !tool) continue;

      due.push({
        reminderKey: key,
        borrower: { firstName: borrower.firstName, email: borrower.email },
        lender: { firstName: owner?.firstName ?? "your neighbor" },
        tool: { name: tool.name },
        dueDate: loan.endDate,
        daysOverdue: daysBetween(loan.endDate, asOf),
        url: `${appUrl()}/requests`,
      });
    }
    return due;
  },
});

export const record = internalMutation({
  args: {
    key: v.string(),
    status: reminderStatusValidator,
    channel: v.string(),
    error: v.optional(v.string()),
  },
  handler: async (ctx, args): Promise<"created" | "updated" | "duplicate" | "unknown_loan"> => {
    const match = REMINDER_KEY_PATTERN.exec(args.key);
    const loanId = match ? ctx.db.normalizeId("loans", match[1]) : null;
    if (!match || !loanId || !(await ctx.db.get(loanId))) return "unknown_loan";

    const now = Date.now();
    const error = args.status === "failed" ? args.error : undefined;
    const existing = await ctx.db
      .query("reminders")
      .withIndex("by_key", (q) => q.eq("key", args.key))
      .unique();

    if (!existing) {
      await ctx.db.insert("reminders", {
        loanId,
        key: args.key,
        forDate: match[2],
        status: args.status,
        channel: args.channel,
        error,
        reports: 1,
        updatedAt: now,
      });
      return "created";
    }

    // A sent reminder is final; a late or replayed "failed" report must not undo it.
    if (
      existing.status === "sent" ||
      (existing.status === args.status && existing.error === error)
    ) {
      return "duplicate";
    }

    await ctx.db.patch(existing._id, {
      status: args.status,
      channel: args.channel,
      error,
      reports: existing.reports + 1,
      updatedAt: now,
    });
    return "updated";
  },
});
