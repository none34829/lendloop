import { describe, expect, test } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import { ISSUER, expectError, insertLoan, listTool, setup, signUp } from "./harness";

describe("roles", () => {
  test("members are users by default, and claims in the token cannot change that", async () => {
    const t = setup();
    const sneaky = t.withIdentity({
      subject: "user_sneaky",
      issuer: ISSUER,
      tokenIdentifier: `${ISSUER}|user_sneaky`,
      name: "Sneaky",
      role: "admin",
    });
    await sneaky.mutation(api.users.sync, {});

    expect(await sneaky.query(api.users.me, {})).toMatchObject({ role: "user" });
    await expectError(sneaky.query(api.admin.loans, {}), "FORBIDDEN");
  });

  test("admin-only functions reject regular members", async () => {
    const t = setup();
    const maya = await signUp(t, "Maya");
    const toolId = await listTool(maya);

    await expectError(maya.as.query(api.admin.loans, {}), "FORBIDDEN");
    await expectError(maya.as.query(api.admin.members, {}), "FORBIDDEN");
    await expectError(maya.as.query(api.admin.automation, {}), "FORBIDDEN");
    await expectError(
      maya.as.mutation(api.admin.removeListing, { toolId, reason: "Not allowed" }),
      "FORBIDDEN",
    );
    await expectError(
      maya.as.mutation(api.admin.setTrusted, { userId: maya.userId, trusted: true }),
      "FORBIDDEN",
    );
  });

  test("members who sign up without a name get a friendly one from their email", async () => {
    const t = setup();
    const robin = t.withIdentity({
      subject: "user_robin",
      issuer: ISSUER,
      tokenIdentifier: `${ISSUER}|user_robin`,
      email: "robin.hood@example.com",
      emailVerified: true,
    });
    await robin.mutation(api.users.sync, {});
    expect(await robin.query(api.users.me, {})).toMatchObject({
      name: "Robin",
      firstName: "Robin",
    });
  });

  test("roles are granted out-of-band by verified email", async () => {
    const t = setup();
    const avery = await signUp(t, "Avery");
    await t.mutation(internal.admin.setRole, { email: "AVERY@example.com", role: "admin" });
    expect(await avery.as.query(api.users.me, {})).toMatchObject({ role: "admin" });
  });
});

describe("admin powers", () => {
  test("can see every loan with contact details", async () => {
    const t = setup();
    const admin = await signUp(t, "Avery", { role: "admin" });
    const maya = await signUp(t, "Maya");
    const sam = await signUp(t, "Sam");
    const toolId = await listTool(maya);
    await insertLoan(t, {
      toolId,
      ownerId: maya.userId,
      borrowerId: sam.userId,
      start: -6,
      end: -2,
      status: "approved",
    });

    const [loan] = await admin.as.query(api.admin.loans, { filter: "overdue" });
    expect(loan).toMatchObject({
      isOverdue: true,
      owner: { name: "Maya Example", email: "maya@example.com" },
      borrower: { name: "Sam Example", email: "sam@example.com" },
    });
  });

  test("can remove any listing, which closes its open requests", async () => {
    const t = setup();
    const admin = await signUp(t, "Avery", { role: "admin" });
    const maya = await signUp(t, "Maya");
    const sam = await signUp(t, "Sam");
    const toolId = await listTool(maya);
    const request = await insertLoan(t, {
      toolId,
      ownerId: maya.userId,
      borrowerId: sam.userId,
      start: 2,
      end: 3,
      status: "pending",
    });

    await expectError(
      admin.as.mutation(api.admin.removeListing, { toolId, reason: "x" }),
      "INVALID",
    );
    await admin.as.mutation(api.admin.removeListing, { toolId, reason: "Unsafe wiring" });

    const tool = await t.run((ctx) => ctx.db.get(toolId));
    expect(tool).toMatchObject({ status: "removed", removalReason: "Unsafe wiring" });
    expect((await t.run((ctx) => ctx.db.get(request)))?.status).toBe("declined");
  });

  test("can mark a lender as trusted, which neighbors then see", async () => {
    const t = setup();
    const admin = await signUp(t, "Avery", { role: "admin" });
    const maya = await signUp(t, "Maya");
    const sam = await signUp(t, "Sam");
    await listTool(maya);

    await admin.as.mutation(api.admin.setTrusted, { userId: maya.userId, trusted: true });
    const [card] = await sam.as.query(api.tools.list, {});
    expect(card.owner.isTrusted).toBe(true);

    await admin.as.mutation(api.admin.setTrusted, { userId: maya.userId, trusted: false });
    const [after] = await sam.as.query(api.tools.list, {});
    expect(after.owner.isTrusted).toBe(false);
  });
});
