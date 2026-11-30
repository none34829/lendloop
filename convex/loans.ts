import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { notify } from "./automation/notifications";
import type { Viewer } from "./lib/auth";
import { LIMITS } from "./lib/constants";
import { rangesOverlap, todayUtc } from "./lib/dates";
import { fail } from "./lib/errors";
import { userMutation, userQuery } from "./lib/functions";
import { loanActivity } from "./model/activity";
import { assertBookableRange, findOverlap, isOut, isOverdue, loansWithStatus } from "./model/loans";
import { createUserLoader, requireUserDoc, toNeighbor } from "./model/people";

type Party = "owner" | "borrower";

async function loadLoanAs(
  ctx: MutationCtx & { viewer: Viewer },
  loanId: Id<"loans">,
  party: Party,
) {
  const loan = await ctx.db.get(loanId);
  if (!loan) fail("NOT_FOUND", "That request doesn't exist.");
  const userId = party === "owner" ? loan.ownerId : loan.borrowerId;
  if (userId !== ctx.viewer._id) {
    fail(
      "FORBIDDEN",
      party === "owner" ? "Only the tool's owner can do that." : "Only the borrower can do that.",
    );
  }
  return loan;
}

async function describe(
  ctx: QueryCtx,
  loan: Doc<"loans">,
  loadUser: ReturnType<typeof createUserLoader>,
  today: string,
) {
  const [tool, owner, borrower, activity] = await Promise.all([
    ctx.db.get(loan.toolId),
    requireUserDoc(loadUser, loan.ownerId),
    requireUserDoc(loadUser, loan.borrowerId),
    loanActivity(ctx, loan),
  ]);
  return {
    _id: loan._id,
    status: loan.status,
    startDate: loan.startDate,
    endDate: loan.endDate,
    note: loan.note,
    closedReason: loan.closedReason,
    requestedAt: loan._creationTime,
    decidedAt: loan.decidedAt,
    returnedAt: loan.returnedAt,
    isOut: isOut(loan, today),
    isOverdue: isOverdue(loan, today),
    tool: {
      _id: loan.toolId,
      name: tool?.name ?? "Removed listing",
      category: tool?.category ?? "other",
      isListed: tool?.status === "listed",
    },
    owner: toNeighbor(owner),
    borrower: toNeighbor(borrower),
    activity,
  };
}

export const mine = userQuery({
  args: {},
  handler: async (ctx) => {
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", ctx.viewer._id))
      .order("desc")
      .take(100);
    const loadUser = createUserLoader(ctx);
    const today = todayUtc();
    return await Promise.all(loans.map((loan) => describe(ctx, loan, loadUser, today)));
  },
});

export const incoming = userQuery({
  args: {},
  handler: async (ctx) => {
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) => q.eq("ownerId", ctx.viewer._id))
      .order("desc")
      .take(100);
    const loadUser = createUserLoader(ctx);
    const today = todayUtc();
    const approvedByTool = new Map<Id<"tools">, Doc<"loans">[]>();
    for (const loan of loans) {
      if (loan.status !== "approved") continue;
      approvedByTool.set(loan.toolId, [...(approvedByTool.get(loan.toolId) ?? []), loan]);
    }

    return await Promise.all(
      loans.map(async (loan) => ({
        ...(await describe(ctx, loan, loadUser, today)),
        clashesWithBooking:
          loan.status === "pending" &&
          findOverlap(loan, approvedByTool.get(loan.toolId) ?? []) !== undefined,
        overlappingRequests:
          loan.status === "pending"
            ? loans.filter(
                (other) =>
                  other._id !== loan._id &&
                  other.status === "pending" &&
                  other.toolId === loan.toolId &&
                  rangesOverlap(loan, other),
              ).length
            : 0,
      })),
    );
  },
});

export const pendingIncomingCount = userQuery({
  args: {},
  handler: async (ctx) => {
    const pending = await ctx.db
      .query("loans")
      .withIndex("by_owner_status", (q) => q.eq("ownerId", ctx.viewer._id).eq("status", "pending"))
      .collect();
    return pending.length;
  },
});

export const request = userMutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, { toolId, startDate, endDate, note }) => {
    const tool = await ctx.db.get(toolId);
    if (!tool || tool.status !== "listed") fail("NOT_FOUND", "That listing doesn't exist anymore.");
    if (tool.ownerId === ctx.viewer._id) fail("FORBIDDEN", "You can't borrow your own tool.");

    const range = { startDate, endDate };
    assertBookableRange(range);

    const cleanNote = note?.trim().replace(/\s+/g, " ") || undefined;
    if (cleanNote && cleanNote.length > LIMITS.note.max) {
      fail("INVALID", `Keep the note under ${LIMITS.note.max} characters.`);
    }

    if (findOverlap(range, await loansWithStatus(ctx, toolId, "approved"))) {
      fail("CONFLICT", "Those dates overlap an existing booking.");
    }

    const openRequests = await ctx.db
      .query("loans")
      .withIndex("by_borrower_status", (q) =>
        q.eq("borrowerId", ctx.viewer._id).eq("status", "pending"),
      )
      .collect();
    if (openRequests.some((loan) => loan.toolId === toolId)) {
      fail("CONFLICT", "You already have a pending request for this tool.");
    }
    if (openRequests.length >= LIMITS.openRequestsPerBorrower) {
      fail("CONFLICT", "You have a lot of open requests. Wait for a few answers first.");
    }

    const loanId = await ctx.db.insert("loans", {
      toolId,
      ownerId: tool.ownerId,
      borrowerId: ctx.viewer._id,
      startDate,
      endDate,
      note: cleanNote,
      status: "pending",
    });
    await notify(ctx, (await ctx.db.get(loanId))!, "loan.requested", "owner");
    return loanId;
  },
});

export const approve = userMutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const loan = await loadLoanAs(ctx, loanId, "owner");
    if (loan.status !== "pending") fail("CONFLICT", "This request has already been answered.");
    if (loan.endDate < todayUtc()) fail("CONFLICT", "These dates have already passed.");

    const tool = await ctx.db.get(loan.toolId);
    if (!tool || tool.status !== "listed") fail("CONFLICT", "This listing has been taken down.");
    if (findOverlap(loan, await loansWithStatus(ctx, loan.toolId, "approved"))) {
      fail("CONFLICT", "You've already lent it out for some of these dates.");
    }

    const now = Date.now();
    await ctx.db.patch(loan._id, { status: "approved", decidedAt: now });
    await notify(ctx, loan, "loan.approved", "borrower");

    const reason = "Those dates went to another neighbor.";
    let autoDeclined = 0;
    for (const other of await loansWithStatus(ctx, loan.toolId, "pending")) {
      if (!rangesOverlap(loan, other)) continue;
      await ctx.db.patch(other._id, { status: "declined", decidedAt: now, closedReason: reason });
      await notify(ctx, other, "loan.declined", "borrower", reason);
      autoDeclined++;
    }
    return { autoDeclined };
  },
});

export const decline = userMutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const loan = await loadLoanAs(ctx, loanId, "owner");
    if (loan.status !== "pending") fail("CONFLICT", "This request has already been answered.");
    await ctx.db.patch(loan._id, { status: "declined", decidedAt: Date.now() });
    await notify(ctx, loan, "loan.declined", "borrower");
  },
});

export const cancel = userMutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const loan = await loadLoanAs(ctx, loanId, "borrower");
    const cancellable = loan.status === "pending" || (loan.status === "approved" && !isOut(loan));
    if (!cancellable) {
      fail(
        "CONFLICT",
        loan.status === "approved"
          ? "This loan has started. The owner marks it returned when they get it back."
          : "This request is already closed.",
      );
    }
    await ctx.db.patch(loan._id, { status: "cancelled", cancelledAt: Date.now() });
    await notify(ctx, loan, "loan.cancelled", "owner");
  },
});

export const markReturned = userMutation({
  args: { loanId: v.id("loans") },
  handler: async (ctx, { loanId }) => {
    const loan = await loadLoanAs(ctx, loanId, "owner");
    if (loan.status !== "approved") fail("CONFLICT", "Only active loans can be marked returned.");
    if (!isOut(loan)) fail("CONFLICT", "This loan hasn't started yet.");
    await ctx.db.patch(loan._id, { status: "returned", returnedAt: Date.now() });
    await notify(ctx, loan, "loan.returned", "borrower");
  },
});
