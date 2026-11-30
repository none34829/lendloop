import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { internalMutation } from "./_generated/server";
import { outboundConfig } from "./automation/config";
import { requeue } from "./automation/notifications";
import { OVERDUE_HEARTBEAT } from "./automation/monitoring";
import { LIMITS } from "./lib/constants";
import { todayUtc } from "./lib/dates";
import { fail } from "./lib/errors";
import { adminMutation, adminQuery } from "./lib/functions";
import { roleValidator } from "./lib/validators";
import { approvedLoans, availabilityFrom } from "./model/availability";
import { closeOpenLoans, isOut, isOverdue } from "./model/loans";
import { createUserLoader, requireUserDoc } from "./model/people";

const PAGE = 200;

const contact = (user: Doc<"users">) => ({
  _id: user._id,
  name: user.name,
  email: user.email ?? null,
  isTrusted: user.trustedAt !== undefined,
});

const loanFilter = v.union(
  v.literal("all"),
  v.literal("pending"),
  v.literal("active"),
  v.literal("overdue"),
  v.literal("closed"),
);

export const loans = adminQuery({
  args: { filter: v.optional(loanFilter) },
  handler: async (ctx, { filter = "all" }) => {
    const today = todayUtc();
    const byStatus = (status: Doc<"loans">["status"]) =>
      ctx.db
        .query("loans")
        .withIndex("by_status_end", (q) => q.eq("status", status))
        .order("desc")
        .take(PAGE);

    let rows: Doc<"loans">[];
    switch (filter) {
      case "pending":
        rows = await byStatus("pending");
        break;
      case "active":
        rows = await byStatus("approved");
        break;
      case "overdue":
        rows = await ctx.db
          .query("loans")
          .withIndex("by_status_end", (q) => q.eq("status", "approved").lt("endDate", today))
          .take(PAGE);
        break;
      case "closed":
        rows = (
          await Promise.all([byStatus("returned"), byStatus("declined"), byStatus("cancelled")])
        )
          .flat()
          .sort((a, b) => b._creationTime - a._creationTime)
          .slice(0, PAGE);
        break;
      default:
        rows = await ctx.db.query("loans").order("desc").take(PAGE);
    }

    const loadUser = createUserLoader(ctx);
    return await Promise.all(
      rows.map(async (loan) => {
        const [tool, owner, borrower] = await Promise.all([
          ctx.db.get(loan.toolId),
          requireUserDoc(loadUser, loan.ownerId),
          requireUserDoc(loadUser, loan.borrowerId),
        ]);
        return {
          _id: loan._id,
          status: loan.status,
          startDate: loan.startDate,
          endDate: loan.endDate,
          requestedAt: loan._creationTime,
          returnedAt: loan.returnedAt,
          closedReason: loan.closedReason,
          isOut: isOut(loan, today),
          isOverdue: isOverdue(loan, today),
          tool: { name: tool?.name ?? "Unknown", category: tool?.category ?? "other" },
          owner: contact(owner),
          borrower: contact(borrower),
        };
      }),
    );
  },
});

export const listings = adminQuery({
  args: {},
  handler: async (ctx) => {
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_status", (q) => q.eq("status", "listed"))
      .order("desc")
      .take(PAGE);
    const loadUser = createUserLoader(ctx);
    const today = todayUtc();
    return await Promise.all(
      tools.map(async (tool) => ({
        _id: tool._id,
        name: tool.name,
        category: tool.category,
        description: tool.description,
        listedAt: tool._creationTime,
        owner: contact(await requireUserDoc(loadUser, tool.ownerId)),
        availability: availabilityFrom(await approvedLoans(ctx, tool._id), today),
      })),
    );
  },
});

export const removeListing = adminMutation({
  args: { toolId: v.id("tools"), reason: v.string() },
  handler: async (ctx, { toolId, reason }) => {
    const tool = await ctx.db.get(toolId);
    if (!tool || tool.status !== "listed") fail("NOT_FOUND", "That listing is already gone.");

    const cleanReason = reason.trim().replace(/\s+/g, " ");
    const { min, max } = LIMITS.removalReason;
    if (cleanReason.length < min || cleanReason.length > max) {
      fail("INVALID", `Give a short reason (${min}–${max} characters).`);
    }

    await ctx.db.patch(toolId, {
      status: "removed",
      removedAt: Date.now(),
      removedBy: ctx.viewer._id,
      removalReason: cleanReason,
    });
    await closeOpenLoans(ctx, toolId, `A LendLoop admin removed this listing: ${cleanReason}`);
  },
});

export const members = adminQuery({
  args: {},
  handler: async (ctx) => {
    const users = await ctx.db.query("users").order("desc").take(500);
    return await Promise.all(
      users.map(async (user) => {
        const [listed, lent, returned] = await Promise.all([
          ctx.db
            .query("tools")
            .withIndex("by_owner_status", (q) => q.eq("ownerId", user._id).eq("status", "listed"))
            .collect(),
          ctx.db
            .query("loans")
            .withIndex("by_owner_status", (q) => q.eq("ownerId", user._id).eq("status", "approved"))
            .collect(),
          ctx.db
            .query("loans")
            .withIndex("by_owner_status", (q) => q.eq("ownerId", user._id).eq("status", "returned"))
            .collect(),
        ]);
        return {
          ...contact(user),
          role: user.role,
          joinedAt: user._creationTime,
          trustedAt: user.trustedAt ?? null,
          listings: listed.length,
          activeLoans: lent.length,
          completedLoans: returned.length,
        };
      }),
    );
  },
});

export const setTrusted = adminMutation({
  args: { userId: v.id("users"), trusted: v.boolean() },
  handler: async (ctx, { userId, trusted }) => {
    const user = await ctx.db.get(userId);
    if (!user) fail("NOT_FOUND", "That member doesn't exist.");
    await ctx.db.patch(userId, {
      trustedAt: trusted ? Date.now() : undefined,
      trustedBy: trusted ? ctx.viewer._id : undefined,
    });
  },
});

export const automation = adminQuery({
  args: {},
  handler: async (ctx) => {
    const countOf = async (status: Doc<"notifications">["status"]) =>
      (
        await ctx.db
          .query("notifications")
          .withIndex("by_status", (q) => q.eq("status", status))
          .collect()
      ).length;

    const [pending, delivered, failed, skipped, heartbeat, recent, reminders, failures] =
      await Promise.all([
        countOf("pending"),
        countOf("delivered"),
        countOf("failed"),
        countOf("skipped"),
        ctx.db
          .query("heartbeats")
          .withIndex("by_name", (q) => q.eq("name", OVERDUE_HEARTBEAT))
          .unique(),
        ctx.db.query("notifications").order("desc").take(25),
        ctx.db.query("reminders").order("desc").take(15),
        ctx.db
          .query("workflowFailures")
          .withIndex("by_resolved", (q) => q.eq("resolvedAt", undefined))
          .order("desc")
          .take(20),
      ]);

    const loadUser = createUserLoader(ctx);
    const toolName = async (loanId: Doc<"loans">["_id"]) => {
      const loan = await ctx.db.get(loanId);
      const tool = loan ? await ctx.db.get(loan.toolId) : null;
      return { tool: tool?.name ?? "Unknown", loan };
    };

    return {
      outboundConnected: outboundConfig() !== null,
      counts: { pending, delivered, failed, skipped },
      heartbeat: heartbeat ? { lastSeenAt: heartbeat.lastSeenAt, detail: heartbeat.detail } : null,
      notifications: await Promise.all(
        recent.map(async (n) => ({
          _id: n._id,
          event: n.event,
          status: n.status,
          attempts: n.attempts,
          lastError: n.lastError,
          nextAttemptAt: n.nextAttemptAt,
          at: n.settledAt ?? n._creationTime,
          recipient: (await loadUser(n.recipientId))?.firstName ?? "Unknown",
          tool: (await toolName(n.loanId)).tool,
        })),
      ),
      reminders: await Promise.all(
        reminders.map(async (r) => {
          const { tool, loan } = await toolName(r.loanId);
          return {
            _id: r._id,
            status: r.status,
            forDate: r.forDate,
            error: r.error,
            reports: r.reports,
            at: r.updatedAt,
            tool,
            borrower: loan
              ? ((await loadUser(loan.borrowerId))?.firstName ?? "Unknown")
              : "Unknown",
          };
        }),
      ),
      failures: failures.map((f) => ({
        _id: f._id,
        workflow: f.workflow,
        node: f.node,
        message: f.message,
        executionUrl: f.executionUrl,
        occurredAt: f.occurredAt,
      })),
    };
  },
});

export const retryNotification = adminMutation({
  args: { notificationId: v.id("notifications") },
  handler: async (ctx, { notificationId }) => {
    const notification = await ctx.db.get(notificationId);
    if (!notification) fail("NOT_FOUND", "That notification doesn't exist.");
    if (notification.status !== "failed" && notification.status !== "skipped") {
      fail("CONFLICT", "Only failed or skipped notifications can be retried.");
    }
    await requeue(ctx, notificationId);
  },
});

export const resolveFailure = adminMutation({
  args: { failureId: v.id("workflowFailures") },
  handler: async (ctx, { failureId }) => {
    const failure = await ctx.db.get(failureId);
    if (!failure || failure.resolvedAt) return;
    await ctx.db.patch(failureId, { resolvedAt: Date.now(), resolvedBy: ctx.viewer._id });
  },
});

/**
 * Roles are granted out-of-band only:
 *   npx convex run admin:setRole '{"email":"you@example.com","role":"admin"}'
 */
export const setRole = internalMutation({
  args: { email: v.string(), role: roleValidator },
  handler: async (ctx, { email, role }) => {
    const user = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", email.trim().toLowerCase()))
      .unique();
    if (!user) throw new Error(`No user with a verified email of ${email}. Sign in once first.`);
    await ctx.db.patch(user._id, { role });
    return { userId: user._id, role };
  },
});
