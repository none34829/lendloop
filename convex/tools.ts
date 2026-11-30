import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { LIMITS } from "./lib/constants";
import { todayUtc } from "./lib/dates";
import { fail } from "./lib/errors";
import { publicQuery, userMutation, userQuery } from "./lib/functions";
import { categoryValidator, conditionValidator } from "./lib/validators";
import { approvedLoans, availabilityFrom } from "./model/availability";
import { closeOpenLoans, isOut, loansWithStatus } from "./model/loans";
import { createUserLoader, requireUserDoc, toNeighbor } from "./model/people";
import type { Viewer } from "./lib/auth";

const PUBLIC_BOARD_LIMIT = 60;
const BOARD_LIMIT = 200;

const toolInput = {
  name: v.string(),
  category: categoryValidator,
  condition: conditionValidator,
  description: v.string(),
};

type ToolInput = Pick<Doc<"tools">, "name" | "category" | "condition" | "description">;

function cleanToolInput(input: ToolInput): ToolInput {
  const name = input.name.trim().replace(/\s+/g, " ");
  const description = input.description
    .trim()
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n");

  if (name.length < LIMITS.toolName.min || name.length > LIMITS.toolName.max) {
    fail("INVALID", `Names are ${LIMITS.toolName.min}–${LIMITS.toolName.max} characters.`);
  }
  if (description.length < LIMITS.description.min || description.length > LIMITS.description.max) {
    fail(
      "INVALID",
      `Descriptions are ${LIMITS.description.min}–${LIMITS.description.max} characters.`,
    );
  }
  return { name, description, category: input.category, condition: input.condition };
}

async function loadOwnTool(ctx: QueryCtx, viewer: Viewer, toolId: Doc<"tools">["_id"]) {
  const tool = await ctx.db.get(toolId);
  if (!tool || tool.status !== "listed") fail("NOT_FOUND", "That listing doesn't exist anymore.");
  if (tool.ownerId !== viewer._id) fail("FORBIDDEN", "You can only change your own listings.");
  return tool;
}

/** Signed-out landing page. Only name and category are exposed, never the owner. */
export const listPublic = publicQuery({
  args: {},
  returns: v.array(v.object({ _id: v.id("tools"), name: v.string(), category: categoryValidator })),
  handler: async (ctx) => {
    const today = todayUtc();
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_status", (q) => q.eq("status", "listed"))
      .order("desc")
      .take(PUBLIC_BOARD_LIMIT * 2);

    const available = [];
    for (const tool of tools) {
      const availability = availabilityFrom(await approvedLoans(ctx, tool._id), today);
      if (availability.state !== "available") continue;
      available.push({ _id: tool._id, name: tool.name, category: tool.category });
      if (available.length === PUBLIC_BOARD_LIMIT) break;
    }
    return available;
  },
});

export const list = userQuery({
  args: {
    category: v.optional(categoryValidator),
    search: v.optional(v.string()),
  },
  handler: async (ctx, { category, search }) => {
    const term = search?.trim().slice(0, 60);
    const tools = term
      ? await ctx.db
          .query("tools")
          .withSearchIndex("search_name", (q) => {
            const query = q.search("name", term).eq("status", "listed");
            return category ? query.eq("category", category) : query;
          })
          .take(BOARD_LIMIT)
      : await ctx.db
          .query("tools")
          .withIndex(category ? "by_status_category" : "by_status", (q) =>
            category ? q.eq("status", "listed").eq("category", category) : q.eq("status", "listed"),
          )
          .order("desc")
          .take(BOARD_LIMIT);

    const today = todayUtc();
    const loadUser = createUserLoader(ctx);
    return await Promise.all(
      tools.map(async (tool) => {
        const owner = await requireUserDoc(loadUser, tool.ownerId);
        return {
          _id: tool._id,
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          owner: toNeighbor(owner),
          isMine: tool.ownerId === ctx.viewer._id,
          availability: availabilityFrom(await approvedLoans(ctx, tool._id), today),
        };
      }),
    );
  },
});

export const get = userQuery({
  args: { toolId: v.string() },
  handler: async (ctx, args) => {
    const toolId = ctx.db.normalizeId("tools", args.toolId);
    const tool = toolId ? await ctx.db.get(toolId) : null;
    if (!tool || tool.status !== "listed") return null;

    const isMine = tool.ownerId === ctx.viewer._id;
    const [owner, approved, pending] = await Promise.all([
      ctx.db.get(tool.ownerId),
      approvedLoans(ctx, tool._id),
      loansWithStatus(ctx, tool._id, "pending"),
    ]);
    if (!owner) return null;

    const viewerLoan =
      approved.find((loan) => loan.borrowerId === ctx.viewer._id) ??
      pending.find((loan) => loan.borrowerId === ctx.viewer._id);

    return {
      _id: tool._id,
      name: tool.name,
      category: tool.category,
      condition: tool.condition,
      description: tool.description,
      listedAt: tool._creationTime,
      owner: toNeighbor(owner),
      isMine,
      availability: availabilityFrom(approved, todayUtc()),
      bookings: approved.map(({ startDate, endDate }) => ({ startDate, endDate })),
      viewerLoan: viewerLoan
        ? {
            _id: viewerLoan._id,
            status: viewerLoan.status,
            startDate: viewerLoan.startDate,
            endDate: viewerLoan.endDate,
          }
        : null,
      pendingCount: isMine ? pending.length : 0,
    };
  },
});

export const mine = userQuery({
  args: {},
  handler: async (ctx) => {
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_owner_status", (q) => q.eq("ownerId", ctx.viewer._id).eq("status", "listed"))
      .order("desc")
      .collect();

    const today = todayUtc();
    const loadUser = createUserLoader(ctx);
    return await Promise.all(
      tools.map(async (tool) => {
        const [approved, pending] = await Promise.all([
          approvedLoans(ctx, tool._id),
          loansWithStatus(ctx, tool._id, "pending"),
        ]);
        const current = approved.find((loan) => isOut(loan, today));
        const borrower = current ? await loadUser(current.borrowerId) : null;
        return {
          _id: tool._id,
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          listedAt: tool._creationTime,
          availability: availabilityFrom(approved, today),
          heldBy: borrower ? borrower.firstName : null,
          pendingCount: pending.length,
          upcomingCount: approved.filter((loan) => loan.startDate > today).length,
        };
      }),
    );
  },
});

export const create = userMutation({
  args: toolInput,
  handler: async (ctx, args) => {
    return await ctx.db.insert("tools", {
      ...cleanToolInput(args),
      ownerId: ctx.viewer._id,
      status: "listed",
    });
  },
});

export const update = userMutation({
  args: { toolId: v.id("tools"), ...toolInput },
  handler: async (ctx, { toolId, ...input }) => {
    await loadOwnTool(ctx, ctx.viewer, toolId);
    await ctx.db.patch(toolId, cleanToolInput(input));
  },
});

export const remove = userMutation({
  args: { toolId: v.id("tools") },
  handler: async (ctx, { toolId }) => {
    const tool = await loadOwnTool(ctx, ctx.viewer, toolId);
    const approved = await loansWithStatus(ctx, toolId, "approved");
    if (approved.some((loan) => isOut(loan))) {
      fail("CONFLICT", "This tool is out on loan. Mark it returned before removing it.");
    }

    await ctx.db.patch(tool._id, {
      status: "removed",
      removedAt: Date.now(),
      removedBy: ctx.viewer._id,
    });
    await closeOpenLoans(ctx, tool._id, `${ctx.viewer.firstName} took this listing down.`);
  },
});
