import { describe, expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import { expectError, insertLoan, listTool, setup, signUp } from "./harness";

describe("public board", () => {
  test("exposes only name and category of tools that are free right now", async () => {
    const t = setup();
    const maya = await signUp(t, "Maya");
    const sam = await signUp(t, "Sam");
    const drill = await listTool(maya, "Cordless drill");
    const ladder = await listTool(maya, "Ladder");
    await insertLoan(t, {
      toolId: ladder,
      ownerId: maya.userId,
      borrowerId: sam.userId,
      start: -1,
      end: 2,
      status: "approved",
    });

    const board = await t.query(api.tools.listPublic, {});

    expect(board).toEqual([{ _id: drill, name: "Cordless drill", category: "power-tools" }]);
  });

  test("hides removed listings", async () => {
    const t = setup();
    const maya = await signUp(t, "Maya");
    const toolId = await listTool(maya);
    await maya.as.mutation(api.tools.remove, { toolId });

    expect(await t.query(api.tools.listPublic, {})).toEqual([]);
  });
});

describe("listings", () => {
  test("signed-out visitors cannot list or browse", async () => {
    const t = setup();
    await expectError(
      t.mutation(api.tools.create, {
        name: "Drill",
        category: "power-tools",
        condition: "good",
        description: "A perfectly good drill.",
      }),
      "UNAUTHENTICATED",
    );
    await expectError(t.query(api.tools.list, {}), "UNAUTHENTICATED");
  });

  test("validates and normalizes input", async () => {
    const t = setup();
    const maya = await signUp(t, "Maya");
    await expectError(
      maya.as.mutation(api.tools.create, {
        name: "x",
        category: "garden",
        condition: "good",
        description: "Long enough description.",
      }),
      "INVALID",
    );

    const toolId = await maya.as.mutation(api.tools.create, {
      name: "  Hedge    trimmer ",
      category: "garden",
      condition: "fair",
      description: "  Corded, 55cm blade.  ",
    });
    const tool = await t.run((ctx) => ctx.db.get(toolId));
    expect(tool).toMatchObject({ name: "Hedge trimmer", description: "Corded, 55cm blade." });
  });

  test("only the owner can edit or delete a listing", async () => {
    const t = setup();
    const maya = await signUp(t, "Maya");
    const sam = await signUp(t, "Sam");
    const toolId = await listTool(maya);

    await expectError(
      sam.as.mutation(api.tools.update, {
        toolId,
        name: "Mine now",
        category: "garden",
        condition: "good",
        description: "Definitely belongs to Sam.",
      }),
      "FORBIDDEN",
    );
    await expectError(sam.as.mutation(api.tools.remove, { toolId }), "FORBIDDEN");

    await maya.as.mutation(api.tools.update, {
      toolId,
      name: "Drill (18V)",
      category: "power-tools",
      condition: "like-new",
      description: "Two batteries and a charger.",
    });
    expect((await t.run((ctx) => ctx.db.get(toolId)))?.name).toBe("Drill (18V)");
  });

  test("the board shows availability and owner first name only", async () => {
    const t = setup();
    const maya = await signUp(t, "Maya");
    const sam = await signUp(t, "Sam");
    const toolId = await listTool(maya);
    await insertLoan(t, {
      toolId,
      ownerId: maya.userId,
      borrowerId: sam.userId,
      start: -5,
      end: -2,
      status: "approved",
    });

    const [card] = await sam.as.query(api.tools.list, {});
    expect(card.owner).toEqual({ _id: maya.userId, firstName: "Maya", isTrusted: false });
    expect(card.availability).toMatchObject({ state: "overdue" });
    expect(card.isMine).toBe(false);
  });

  test("filters by category", async () => {
    const t = setup();
    const maya = await signUp(t, "Maya");
    await listTool(maya, "Drill");
    await maya.as.mutation(api.tools.create, {
      name: "Tent",
      category: "camping",
      condition: "good",
      description: "Sleeps four comfortably.",
    });

    const camping = await maya.as.query(api.tools.list, { category: "camping" });
    expect(camping.map((tool) => tool.name)).toEqual(["Tent"]);
  });

  test("deleting a listing declines open requests, but not while it is out", async () => {
    const t = setup();
    const maya = await signUp(t, "Maya");
    const sam = await signUp(t, "Sam");
    const toolId = await listTool(maya);
    const active = await insertLoan(t, {
      toolId,
      ownerId: maya.userId,
      borrowerId: sam.userId,
      start: 0,
      end: 2,
      status: "approved",
    });

    await expectError(maya.as.mutation(api.tools.remove, { toolId }), "CONFLICT");

    await t.run((ctx) => ctx.db.patch(active, { status: "returned" }));
    const pending = await insertLoan(t, {
      toolId,
      ownerId: maya.userId,
      borrowerId: sam.userId,
      start: 5,
      end: 6,
      status: "pending",
    });
    await maya.as.mutation(api.tools.remove, { toolId });

    const loan = await t.run((ctx) => ctx.db.get(pending));
    expect(loan?.status).toBe("declined");
    expect(loan?.closedReason).toMatch(/took this listing down/);
  });
});
