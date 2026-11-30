import { httpRouter } from "convex/server";
import { z } from "zod";
import { internal } from "./_generated/api";
import { httpAction, type ActionCtx } from "./_generated/server";
import { inboundSecret } from "./automation/config";
import { OVERDUE_HEARTBEAT } from "./automation/monitoring";
import { REMINDER_KEY_PATTERN } from "./automation/reminders";
import { todayUtc } from "./lib/dates";
import { SIGNATURE_HEADER, TIMESTAMP_HEADER, verifySignature } from "./lib/signing";

const MAX_BODY_BYTES = 16 * 1024;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function invalid(error: z.ZodError) {
  const issues = error.issues.map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`);
  return json({ error: "invalid_payload", issues }, 400);
}

/** Wraps a handler so it only ever sees requests signed with N8N_TO_CONVEX_SECRET. */
function signedEndpoint(handle: (ctx: ActionCtx, body: unknown) => Promise<Response>) {
  return httpAction(async (ctx, request) => {
    const secret = inboundSecret();
    if (!secret) return json({ error: "automation_disabled" }, 503);

    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return json({ error: "payload_too_large" }, 413);

    const verdict = await verifySignature({
      secret,
      body: raw,
      timestamp: request.headers.get(TIMESTAMP_HEADER),
      signature: request.headers.get(SIGNATURE_HEADER),
    });
    if (!verdict.ok) {
      console.warn(`Rejected ${new URL(request.url).pathname}: ${verdict.reason} signature`);
      return json({ error: "invalid_signature" }, 401);
    }

    let body: unknown = null;
    if (raw) {
      try {
        body = JSON.parse(raw);
      } catch {
        return json({ error: "invalid_json" }, 400);
      }
    }
    return handle(ctx, body);
  });
}

const reminderReport = z.object({
  reminderKey: z.string().regex(REMINDER_KEY_PATTERN),
  status: z.enum(["sent", "failed"]),
  channel: z.string().min(1).max(32).default("email"),
  error: z.string().max(500).optional(),
});

const workflowFailure = z.object({
  executionId: z.union([z.string().min(1).max(64), z.number()]).transform(String),
  workflow: z.string().min(1).max(120),
  node: z.string().max(120).optional(),
  message: z.string().min(1).max(1000),
  executionUrl: z.url().max(500).optional(),
  occurredAt: z
    .string()
    .refine((value) => !Number.isNaN(Date.parse(value)), "must be an ISO date")
    .optional(),
});

const http = httpRouter();

http.route({
  path: "/automation/overdue-loans",
  method: "GET",
  handler: signedEndpoint(async (ctx) => {
    const asOf = todayUtc();
    const loans = await ctx.runQuery(internal.automation.reminders.listOverdue, { asOf });
    await ctx.runMutation(internal.automation.monitoring.beat, {
      name: OVERDUE_HEARTBEAT,
      detail: `${loans.length} overdue ${loans.length === 1 ? "loan" : "loans"} to remind`,
    });
    return json({ asOf, loans });
  }),
});

http.route({
  path: "/automation/reminders",
  method: "POST",
  handler: signedEndpoint(async (ctx, body) => {
    const parsed = reminderReport.safeParse(body);
    if (!parsed.success) return invalid(parsed.error);

    const { reminderKey, ...report } = parsed.data;
    const result = await ctx.runMutation(internal.automation.reminders.record, {
      key: reminderKey,
      ...report,
    });
    if (result === "unknown_loan") return json({ error: "unknown_loan" }, 422);
    return json({ ok: true, result });
  }),
});

http.route({
  path: "/automation/workflow-errors",
  method: "POST",
  handler: signedEndpoint(async (ctx, body) => {
    const parsed = workflowFailure.safeParse(body);
    if (!parsed.success) return invalid(parsed.error);

    const { occurredAt, ...failure } = parsed.data;
    const result = await ctx.runMutation(internal.automation.monitoring.recordFailure, {
      ...failure,
      occurredAt: occurredAt ? Date.parse(occurredAt) : Date.now(),
    });
    return json({ ok: true, result });
  }),
});

export default http;
