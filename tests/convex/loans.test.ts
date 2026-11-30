import { describe, expect, test } from "vitest";
import { api } from "../../convex/_generated/api";
import { day, expectError, insertLoan, listTool, setup, signUp } from "./harness";

async function neighborhood() {
  const t = setup();
  const maya = await signUp(t, "Maya");
  const sam = await signUp(t, "Sam");
  const priya = await signUp(t, "Priya");
  const toolId = await listTool(maya);
  return { t, maya, sam, priya, toolId };
}

describe("requesting", () => {
  test("creates a pending request and queues a notification for the owner", async () => {
    const { t, maya, sam, toolId } = await neighborhood();
    const loanId = await sam.as.mutation(api.loans.request, {
      toolId,
      startDate: day(2),
      endDate: day(4),
      note: "  Building a   deck ",
    });

    const loan = await t.run((ctx) => ctx.db.get(loanId));
    expect(loan).toMatchObject({ status: "pending", note: "Building a deck" });

    const notifications = await t.run((ctx) => ctx.db.query("notifications").collect());
    expect(notifications).toMatchObject([
      { event: "loan.requested", recipientId: maya.userId, status: "pending" },
    ]);
  });

  test("rejects borrowing your own tool", async () => {
    const { maya, toolId } = await neighborhood();
    await expectError(
      maya.as.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) }),
      "FORBIDDEN",
    );
  });

  test.each([
    ["in the past", -2, 1],
    ["ending before it starts", 4, 2],
    ["longer than 30 days", 1, 31],
    ["beyond the booking horizon", 130, 131],
  ])("rejects a range %s", async (_, start, end) => {
    const { sam, toolId } = await neighborhood();
    await expectError(
      sam.as.mutation(api.loans.request, { toolId, startDate: day(start), endDate: day(end) }),
      "INVALID",
    );
  });

  test("rejects dates that overlap a booking, and duplicate requests", async () => {
    const { t, maya, sam, priya, toolId } = await neighborhood();
    await insertLoan(t, {
      toolId,
      ownerId: maya.userId,
      borrowerId: priya.userId,
      start: 3,
      end: 5,
      status: "approved",
    });

    await expectError(
      sam.as.mutation(api.loans.request, { toolId, startDate: day(5), endDate: day(6) }),
      "CONFLICT",
    );

    await sam.as.mutation(api.loans.request, { toolId, startDate: day(6), endDate: day(7) });
    await expectError(
      sam.as.mutation(api.loans.request, { toolId, startDate: day(8), endDate: day(9) }),
      "CONFLICT",
    );
  });
});

describe("answering", () => {
  test("only the owner can approve or decline", async () => {
    const { maya, sam, priya, toolId } = await neighborhood();
    const loanId = await sam.as.mutation(api.loans.request, {
      toolId,
      startDate: day(1),
      endDate: day(2),
    });

    await expectError(sam.as.mutation(api.loans.approve, { loanId }), "FORBIDDEN");
    await expectError(priya.as.mutation(api.loans.approve, { loanId }), "FORBIDDEN");
    await expectError(priya.as.mutation(api.loans.decline, { loanId }), "FORBIDDEN");

    await maya.as.mutation(api.loans.decline, { loanId });
    await expectError(maya.as.mutation(api.loans.approve, { loanId }), "CONFLICT");
  });

  test("approving declines overlapping requests and tells each borrower", async () => {
    const { t, maya, sam, priya, toolId } = await neighborhood();
    const first = await sam.as.mutation(api.loans.request, {
      toolId,
      startDate: day(2),
      endDate: day(4),
    });
    const clashing = await priya.as.mutation(api.loans.request, {
      toolId,
      startDate: day(4),
      endDate: day(5),
    });

    const result = await maya.as.mutation(api.loans.approve, { loanId: first });
    expect(result).toEqual({ autoDeclined: 1 });

    const declined = await t.run((ctx) => ctx.db.get(clashing));
    expect(declined).toMatchObject({ status: "declined", closedReason: expect.any(String) });

    const events = await t.run((ctx) => ctx.db.query("notifications").collect());
    expect(events.map((n) => [n.event, n.recipientId])).toEqual(
      expect.arrayContaining([
        ["loan.approved", sam.userId],
        ["loan.declined", priya.userId],
      ]),
    );
  });
});

describe("cancelling and returning", () => {
  test("only the borrower can cancel, and only before the loan starts", async () => {
    const { t, maya, sam, toolId } = await neighborhood();
    const upcoming = await insertLoan(t, {
      toolId,
      ownerId: maya.userId,
      borrowerId: sam.userId,
      start: 3,
      end: 4,
      status: "approved",
    });
    const started = await insertLoan(t, {
      toolId,
      ownerId: maya.userId,
      borrowerId: sam.userId,
      start: 0,
      end: 1,
      status: "approved",
    });

    await expectError(maya.as.mutation(api.loans.cancel, { loanId: upcoming }), "FORBIDDEN");
    await expectError(sam.as.mutation(api.loans.cancel, { loanId: started }), "CONFLICT");

    await sam.as.mutation(api.loans.cancel, { loanId: upcoming });
    expect((await t.run((ctx) => ctx.db.get(upcoming)))?.status).toBe("cancelled");
  });

  test("only the owner marks a started loan returned", async () => {
    const { t, maya, sam, toolId } = await neighborhood();
    const future = await insertLoan(t, {
      toolId,
      ownerId: maya.userId,
      borrowerId: sam.userId,
      start: 2,
      end: 3,
      status: "approved",
    });
    const overdue = await insertLoan(t, {
      toolId,
      ownerId: maya.userId,
      borrowerId: sam.userId,
      start: -4,
      end: -1,
      status: "approved",
    });

    await expectError(sam.as.mutation(api.loans.markReturned, { loanId: overdue }), "FORBIDDEN");
    await expectError(maya.as.mutation(api.loans.markReturned, { loanId: future }), "CONFLICT");

    await maya.as.mutation(api.loans.markReturned, { loanId: overdue });
    const loan = await t.run((ctx) => ctx.db.get(overdue));
    expect(loan).toMatchObject({ status: "returned", returnedAt: expect.any(Number) });
  });
});

describe("views", () => {
  test("incoming and my requests only show the viewer's side", async () => {
    const { maya, sam, priya, toolId } = await neighborhood();
    await sam.as.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) });
    await priya.as.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) });

    const incoming = await maya.as.query(api.loans.incoming, {});
    expect(incoming).toHaveLength(2);
    expect(incoming[0].overlappingRequests).toBe(1);
    expect(await maya.as.query(api.loans.pendingIncomingCount, {})).toBe(2);

    const samsRequests = await sam.as.query(api.loans.mine, {});
    expect(samsRequests).toHaveLength(1);
    expect(samsRequests[0].owner).toEqual({
      _id: maya.userId,
      firstName: "Maya",
      isTrusted: false,
    });

    expect(await sam.as.query(api.loans.incoming, {})).toEqual([]);
  });
});
