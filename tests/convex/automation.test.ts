import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { todayUtc } from "../../convex/lib/dates";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, signedHeaders } from "../../convex/lib/signing";
import { type Harness, day, insertLoan, listTool, setup, signUp } from "./harness";

const INBOUND = "n8n-to-convex-secret-for-tests-0123456789";
const OUTBOUND = "convex-to-n8n-secret-for-tests-0123456789";
const WEBHOOK = "https://n8n.test/webhook/lendloop/loan-events";

beforeEach(() => {
  vi.stubEnv("N8N_TO_CONVEX_SECRET", INBOUND);
  vi.stubEnv("CONVEX_TO_N8N_SECRET", OUTBOUND);
  vi.stubEnv("N8N_LOAN_EVENTS_URL", WEBHOOK);
  vi.stubEnv("APP_URL", "https://lendloop.test");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function signedFetch(t: Harness, path: string, body?: unknown, secret = INBOUND) {
  const raw = body === undefined ? "" : JSON.stringify(body);
  return await t.fetch(path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json", ...(await signedHeaders(secret, raw)) },
    body: body === undefined ? undefined : raw,
  });
}

async function overdueLoan() {
  const t = setup();
  const theo = await signUp(t, "Theo");
  const priya = await signUp(t, "Priya");
  const toolId = await listTool(theo, "Leaf blower");
  const loanId = await insertLoan(t, {
    toolId,
    ownerId: theo.userId,
    borrowerId: priya.userId,
    start: -7,
    end: -3,
    status: "approved",
  });
  return { t, theo, priya, toolId, loanId };
}

describe("request signing", () => {
  test("rejects unsigned, tampered, wrongly keyed and stale requests", async () => {
    const t = setup();

    expect((await t.fetch("/automation/overdue-loans", { method: "GET" })).status).toBe(401);

    const headers = await signedHeaders(INBOUND, JSON.stringify({ status: "sent" }));
    const tampered = await t.fetch("/automation/reminders", {
      method: "POST",
      headers,
      body: JSON.stringify({ status: "failed" }),
    });
    expect(tampered.status).toBe(401);

    expect((await signedFetch(t, "/automation/overdue-loans", undefined, OUTBOUND)).status).toBe(
      401,
    );

    const stale = await signedHeaders(INBOUND, "", Date.now() - 10 * 60 * 1000);
    expect(
      (await t.fetch("/automation/overdue-loans", { method: "GET", headers: stale })).status,
    ).toBe(401);
  });

  test("returns 503 when automation is not configured", async () => {
    vi.stubEnv("N8N_TO_CONVEX_SECRET", "");
    const t = setup();
    expect((await signedFetch(t, "/automation/overdue-loans")).status).toBe(503);
  });
});

describe("overdue reminders", () => {
  test("lists overdue loans with only the fields a reminder needs", async () => {
    const { t, loanId } = await overdueLoan();

    const response = await signedFetch(t, "/automation/overdue-loans");
    expect(response.status).toBe(200);
    const body = await response.json();

    expect(body).toEqual({
      asOf: todayUtc(),
      loans: [
        {
          reminderKey: `overdue:${loanId}:${todayUtc()}`,
          borrower: { firstName: "Priya", email: "priya@example.com" },
          lender: { firstName: "Theo" },
          tool: { name: "Leaf blower" },
          dueDate: day(-3),
          daysOverdue: 3,
          url: "https://lendloop.test/requests",
        },
      ],
    });
  });

  test("checks in a heartbeat on every run", async () => {
    const { t } = await overdueLoan();
    await signedFetch(t, "/automation/overdue-loans");
    const beat = await t.run((ctx) => ctx.db.query("heartbeats").unique());
    expect(beat).toMatchObject({ name: "overdue-reminders", detail: "1 overdue loan to remind" });
  });

  test("write-backs are idempotent and a sent reminder is final", async () => {
    const { t, loanId } = await overdueLoan();
    const reminderKey = `overdue:${loanId}:${todayUtc()}`;
    const report = (status: "sent" | "failed", error?: string) =>
      signedFetch(t, "/automation/reminders", { reminderKey, status, channel: "email", error });

    expect(await (await report("failed", "SMTP timeout")).json()).toMatchObject({
      result: "created",
    });
    expect(await (await report("sent")).json()).toMatchObject({ result: "updated" });
    expect(await (await report("sent")).json()).toMatchObject({ result: "duplicate" });
    expect(await (await report("failed", "late retry")).json()).toMatchObject({
      result: "duplicate",
    });

    const reminders = await t.run((ctx) => ctx.db.query("reminders").collect());
    expect(reminders).toHaveLength(1);
    expect(reminders[0]).toMatchObject({ status: "sent", reports: 2 });
    expect(reminders[0].error).toBeUndefined();

    const next = await (await signedFetch(t, "/automation/overdue-loans")).json();
    expect(next.loans).toEqual([]);
  });

  test("shows up in the loan's activity for the borrower", async () => {
    const { t, priya, loanId } = await overdueLoan();
    await signedFetch(t, "/automation/reminders", {
      reminderKey: `overdue:${loanId}:${todayUtc()}`,
      status: "sent",
    });
    const [loan] = await priya.as.query(api.loans.mine, {});
    expect(loan.activity).toMatchObject([{ kind: "reminder", status: "sent" }]);
  });

  test("validates write-back payloads", async () => {
    const { t, loanId } = await overdueLoan();
    const bad = await signedFetch(t, "/automation/reminders", {
      reminderKey: "overdue:not a key",
      status: "maybe",
    });
    expect(bad.status).toBe(400);

    const unknown = await signedFetch(t, "/automation/reminders", {
      reminderKey: `overdue:${String(loanId).replace(/.$/, "z")}x:${todayUtc()}`,
      status: "sent",
    });
    expect(unknown.status).toBe(422);
  });
});

describe("workflow failures", () => {
  test("are recorded once per execution", async () => {
    const t = setup();
    const failure = {
      executionId: 4821,
      workflow: "LendLoop · Overdue reminders",
      node: "Fetch overdue loans",
      message: "connect ECONNREFUSED",
      executionUrl: "https://n8n.test/workflow/abc/executions/4821",
      occurredAt: new Date().toISOString(),
    };
    expect(
      await (await signedFetch(t, "/automation/workflow-errors", failure)).json(),
    ).toMatchObject({
      result: "created",
    });
    expect(
      await (await signedFetch(t, "/automation/workflow-errors", failure)).json(),
    ).toMatchObject({
      result: "duplicate",
    });
    expect(await t.run((ctx) => ctx.db.query("workflowFailures").collect())).toHaveLength(1);
  });
});

describe("loan event delivery", () => {
  async function requested(options: { borrowerEmail?: string | null } = {}) {
    const t = setup();
    const maya = await signUp(t, "Maya", { email: options.borrowerEmail });
    const sam = await signUp(t, "Sam");
    const toolId = await listTool(sam, "Ladder");
    await maya.as.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) });
    const loanId = await maya.as.mutation(api.loans.request, {
      toolId: await listTool(sam, "Tent"),
      startDate: day(1),
      endDate: day(2),
    });
    const notification = await t.run((ctx) =>
      ctx.db
        .query("notifications")
        .withIndex("by_loan", (q) => q.eq("loanId", loanId))
        .unique(),
    );
    return { t, maya, sam, loanId, notificationId: notification!._id };
  }

  const deliver = (t: Harness, notificationId: Id<"notifications">) =>
    t.action(internal.automation.notifications.deliver, { notificationId });

  const statusOf = async (t: Harness, notificationId: Id<"notifications">) =>
    await t.run((ctx) => ctx.db.get(notificationId));

  test("posts a signed, minimal payload to n8n", async () => {
    const { t, notificationId } = await requested();
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response("ok"));
    vi.stubGlobal("fetch", fetchMock);

    await deliver(t, notificationId);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(WEBHOOK);
    const headers = init.headers as Record<string, string>;
    expect(headers[TIMESTAMP_HEADER]).toMatch(/^\d+$/);
    expect(headers[SIGNATURE_HEADER]).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.parse(init.body as string)).toEqual({
      id: notificationId,
      type: "loan.requested",
      occurredAt: expect.any(String),
      recipient: { firstName: "Sam", email: "sam@example.com", role: "owner" },
      counterpart: { firstName: "Maya" },
      tool: { name: "Tent" },
      loan: { startDate: day(1), endDate: day(2) },
      reason: null,
      url: "https://lendloop.test/incoming",
    });
    expect(await statusOf(t, notificationId)).toMatchObject({ status: "delivered", attempts: 1 });
  });

  test("retries server errors with backoff, then gives up visibly", async () => {
    const { t, notificationId } = await requested();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("boom", { status: 502 })),
    );

    await deliver(t, notificationId);
    expect(await statusOf(t, notificationId)).toMatchObject({
      status: "pending",
      attempts: 1,
      lastError: "n8n responded with HTTP 502",
      nextAttemptAt: expect.any(Number),
    });

    for (let i = 0; i < 4; i++) await deliver(t, notificationId);
    expect(await statusOf(t, notificationId)).toMatchObject({ status: "failed", attempts: 5 });
  });

  test("does not retry a rejected payload", async () => {
    const { t, notificationId } = await requested();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("bad signature", { status: 401 })),
    );
    await deliver(t, notificationId);
    expect(await statusOf(t, notificationId)).toMatchObject({ status: "failed", attempts: 1 });
  });

  test("skips recipients without a verified email instead of failing", async () => {
    const t = setup();
    const maya = await signUp(t, "Maya");
    const sam = await signUp(t, "Sam", { email: null });
    const toolId = await listTool(sam);
    await maya.as.mutation(api.loans.request, { toolId, startDate: day(1), endDate: day(2) });
    const [notification] = await t.run((ctx) => ctx.db.query("notifications").collect());
    vi.stubGlobal("fetch", vi.fn());

    await deliver(t, notification._id);
    expect(await statusOf(t, notification._id)).toMatchObject({
      status: "skipped",
      lastError: "No verified email on file.",
    });
  });

  test("skips quietly when n8n is not connected", async () => {
    vi.stubEnv("N8N_LOAN_EVENTS_URL", "");
    const { t, notificationId } = await requested();
    await deliver(t, notificationId);
    expect(await statusOf(t, notificationId)).toMatchObject({ status: "skipped" });
  });

  test("admins can retry a failed delivery", async () => {
    const { t, notificationId } = await requested();
    const admin = await signUp(t, "Avery", { role: "admin" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("nope", { status: 400 })),
    );
    await deliver(t, notificationId);

    await admin.as.mutation(api.admin.retryNotification, { notificationId });
    expect(await statusOf(t, notificationId)).toMatchObject({ status: "pending", attempts: 0 });
  });
});
