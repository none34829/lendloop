import { v } from "convex/values";
import { internalMutation } from "../_generated/server";

export const OVERDUE_HEARTBEAT = "overdue-reminders";

export const recordFailure = internalMutation({
  args: {
    executionId: v.string(),
    workflow: v.string(),
    node: v.optional(v.string()),
    message: v.string(),
    executionUrl: v.optional(v.string()),
    occurredAt: v.number(),
  },
  handler: async (ctx, args): Promise<"created" | "duplicate"> => {
    const existing = await ctx.db
      .query("workflowFailures")
      .withIndex("by_execution", (q) => q.eq("executionId", args.executionId))
      .unique();
    if (existing) return "duplicate";
    await ctx.db.insert("workflowFailures", args);
    return "created";
  },
});

export const beat = internalMutation({
  args: { name: v.string(), detail: v.optional(v.string()) },
  handler: async (ctx, { name, detail }) => {
    const existing = await ctx.db
      .query("heartbeats")
      .withIndex("by_name", (q) => q.eq("name", name))
      .unique();
    if (existing) {
      await ctx.db.patch(existing._id, { lastSeenAt: Date.now(), detail });
    } else {
      await ctx.db.insert("heartbeats", { name, lastSeenAt: Date.now(), detail });
    }
  },
});
