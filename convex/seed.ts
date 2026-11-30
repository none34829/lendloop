import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internalMutation } from "./_generated/server";
import type { Category, Condition } from "./lib/constants";
import { addDays, todayUtc } from "./lib/dates";

type ToolSeed = { name: string; category: Category; condition: Condition; description: string };

const SHEDS: Record<string, ToolSeed[]> = {
  maya: [
    {
      name: "Cordless drill driver",
      category: "power-tools",
      condition: "good",
      description: "18V with two batteries and a bit set. Charger lives in the case.",
    },
    {
      name: "Random orbital sander",
      category: "power-tools",
      condition: "like-new",
      description: "125mm, with a handful of 80/120/240 discs. Dust bag included.",
    },
    {
      name: "Pressure washer",
      category: "cleaning",
      condition: "fair",
      description: "Great for decks and patios. Needs an outdoor tap and about 10m of hose.",
    },
  ],
  sam: [
    {
      name: "Four-person tent",
      category: "camping",
      condition: "good",
      description: "Pitches in ten minutes. Footprint and spare pegs in the bag.",
    },
    {
      name: "Two-burner camp stove",
      category: "camping",
      condition: "well-loved",
      description: "Runs on standard gas canisters. Bring your own fuel, please.",
    },
    {
      name: "Extension ladder (5m)",
      category: "moving",
      condition: "good",
      description: "Aluminium, locks at every rung. Fits in an estate car with the seats down.",
    },
  ],
  priya: [
    {
      name: "Stand mixer",
      category: "kitchen",
      condition: "like-new",
      description: "Dough hook, whisk and paddle. Ideal for a birthday-cake weekend.",
    },
    {
      name: "Pasta machine",
      category: "kitchen",
      condition: "good",
      description: "Clamp-on roller with fettuccine and spaghetti cutters.",
    },
    {
      name: "Hedge trimmer",
      category: "garden",
      condition: "fair",
      description: "Corded, 55cm blade. Blade guard included; extension lead is not.",
    },
  ],
  theo: [
    {
      name: "Leaf blower",
      category: "garden",
      condition: "good",
      description: "Battery powered and fairly quiet. One battery lasts about 20 minutes.",
    },
    {
      name: "Wallpaper steamer",
      category: "painting",
      condition: "well-loved",
      description: "Takes old wallpaper off in strips. Scraper included.",
    },
    {
      name: "Folding tables (×2)",
      category: "events",
      condition: "good",
      description: "Six-foot trestle tables. Seat eight each with some elbow negotiation.",
    },
  ],
};

const person = v.object({
  key: v.string(),
  clerkUserId: v.string(),
  name: v.string(),
  firstName: v.string(),
  email: v.string(),
  role: v.union(v.literal("user"), v.literal("admin")),
  trusted: v.boolean(),
});

/**
 * Seeds the demo neighborhood. Run through `pnpm seed:demo`, which creates the
 * matching Clerk test accounts first. Safe to re-run: existing people are
 * updated and their sheds are only stocked once.
 */
export const demo = internalMutation({
  args: { issuer: v.string(), people: v.array(person) },
  handler: async (ctx, { issuer, people }) => {
    const ids: Record<string, Id<"users">> = {};

    for (const p of people) {
      const tokenIdentifier = `${issuer}|${p.clerkUserId}`;
      const existing = await ctx.db
        .query("users")
        .withIndex("by_token", (q) => q.eq("tokenIdentifier", tokenIdentifier))
        .unique();
      const fields = {
        name: p.name,
        firstName: p.firstName,
        email: p.email,
        role: p.role,
        trustedAt: p.trusted ? (existing?.trustedAt ?? Date.now()) : undefined,
      };
      if (existing) {
        await ctx.db.patch(existing._id, fields);
        ids[p.key] = existing._id;
      } else {
        ids[p.key] = await ctx.db.insert("users", { tokenIdentifier, ...fields });
      }
    }

    const tools: Record<string, Id<"tools">> = {};
    let stocked = false;
    for (const [key, shed] of Object.entries(SHEDS)) {
      const ownerId = ids[key];
      if (!ownerId) continue;
      const existing = await ctx.db
        .query("tools")
        .withIndex("by_owner_status", (q) => q.eq("ownerId", ownerId))
        .first();
      if (existing) continue;
      stocked = true;
      for (const tool of shed) {
        tools[tool.name] = await ctx.db.insert("tools", { ...tool, ownerId, status: "listed" });
      }
    }

    if (!stocked) return { people: people.length, tools: 0, loans: 0 };

    const today = todayUtc();
    const day = (offset: number) => addDays(today, offset);
    const loans = [
      // History: a completed loan.
      {
        tool: "Cordless drill driver",
        owner: "maya",
        borrower: "sam",
        start: -21,
        end: -18,
        status: "returned",
      },
      // Out right now.
      {
        tool: "Extension ladder (5m)",
        owner: "sam",
        borrower: "priya",
        start: -1,
        end: 3,
        status: "approved",
      },
      // Overdue: feeds the n8n reminder workflow.
      {
        tool: "Leaf blower",
        owner: "theo",
        borrower: "priya",
        start: -7,
        end: -3,
        status: "approved",
      },
      // Upcoming booking.
      {
        tool: "Four-person tent",
        owner: "sam",
        borrower: "maya",
        start: 9,
        end: 12,
        status: "approved",
      },
      // Waiting on an answer.
      {
        tool: "Pressure washer",
        owner: "maya",
        borrower: "theo",
        start: 3,
        end: 4,
        status: "pending",
      },
      {
        tool: "Stand mixer",
        owner: "priya",
        borrower: "maya",
        start: 5,
        end: 6,
        status: "pending",
      },
    ] as const;

    let created = 0;
    for (const loan of loans) {
      const toolId = tools[loan.tool];
      if (!toolId || !ids[loan.owner] || !ids[loan.borrower]) continue;
      await ctx.db.insert("loans", {
        toolId,
        ownerId: ids[loan.owner],
        borrowerId: ids[loan.borrower],
        startDate: day(loan.start),
        endDate: day(loan.end),
        status: loan.status,
        decidedAt: loan.status === "pending" ? undefined : Date.now(),
        returnedAt: loan.status === "returned" ? Date.now() : undefined,
      });
      created++;
    }

    return { people: people.length, tools: Object.keys(tools).length, loans: created };
  },
});
