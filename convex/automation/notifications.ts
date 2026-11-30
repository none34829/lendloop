import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import {
  internalAction,
  internalMutation,
  internalQuery,
  type MutationCtx,
} from "../_generated/server";
import type { LoanEvent } from "../lib/constants";
import { signedHeaders } from "../lib/signing";
import { appUrl, outboundConfig } from "./config";

export const MAX_ATTEMPTS = 5;
const RETRY_DELAYS_MS = [30_000, 2 * 60_000, 10 * 60_000, 60 * 60_000];
const REQUEST_TIMEOUT_MS = 10_000;

/**
 * Records the event and schedules delivery in the same transaction as the state
 * change that caused it, so an event is never lost or sent for a rolled-back write.
 */
export async function notify(
  ctx: MutationCtx,
  loan: Doc<"loans">,
  event: LoanEvent,
  to: "owner" | "borrower",
  reason?: string,
) {
  const notificationId = await ctx.db.insert("notifications", {
    loanId: loan._id,
    event,
    recipientId: to === "owner" ? loan.ownerId : loan.borrowerId,
    reason,
    status: "pending",
    attempts: 0,
  });
  await ctx.scheduler.runAfter(0, internal.automation.notifications.deliver, { notificationId });
}

export async function requeue(ctx: MutationCtx, notificationId: Id<"notifications">) {
  await ctx.db.patch(notificationId, {
    status: "pending",
    attempts: 0,
    nextAttemptAt: undefined,
    settledAt: undefined,
  });
  await ctx.scheduler.runAfter(0, internal.automation.notifications.deliver, { notificationId });
}

/** The only fields n8n receives. Built at send time; nothing here is persisted. */
export type LoanEventPayload = {
  id: string;
  type: LoanEvent;
  occurredAt: string;
  recipient: { firstName: string; email: string; role: "owner" | "borrower" };
  counterpart: { firstName: string };
  tool: { name: string };
  loan: { startDate: string; endDate: string };
  reason: string | null;
  url: string;
};

type Prepared =
  | { kind: "settled" }
  | { kind: "skip"; reason: string }
  | { kind: "send"; payload: LoanEventPayload };

export const prepare = internalQuery({
  args: { notificationId: v.id("notifications") },
  handler: async (ctx, { notificationId }): Promise<Prepared> => {
    const notification = await ctx.db.get(notificationId);
    if (!notification || notification.status !== "pending") return { kind: "settled" };

    const loan = await ctx.db.get(notification.loanId);
    const recipient = await ctx.db.get(notification.recipientId);
    if (!loan || !recipient) return { kind: "skip", reason: "The loan no longer exists." };
    if (!recipient.email) return { kind: "skip", reason: "No verified email on file." };

    const recipientIsOwner = recipient._id === loan.ownerId;
    const [tool, counterpart] = await Promise.all([
      ctx.db.get(loan.toolId),
      ctx.db.get(recipientIsOwner ? loan.borrowerId : loan.ownerId),
    ]);

    return {
      kind: "send",
      payload: {
        id: notification._id,
        type: notification.event,
        occurredAt: new Date(notification._creationTime).toISOString(),
        recipient: {
          firstName: recipient.firstName,
          email: recipient.email,
          role: recipientIsOwner ? "owner" : "borrower",
        },
        counterpart: { firstName: counterpart?.firstName ?? "A neighbor" },
        tool: { name: tool?.name ?? "a tool" },
        loan: { startDate: loan.startDate, endDate: loan.endDate },
        reason: notification.reason ?? null,
        url: `${appUrl()}${recipientIsOwner ? "/incoming" : "/requests"}`,
      },
    };
  },
});

const outcomeValidator = v.union(
  v.literal("delivered"),
  v.literal("retry"),
  v.literal("failed"),
  v.literal("skipped"),
);

type Outcome = { outcome: "delivered" } | { outcome: "retry" | "failed"; error: string };

const isRetryable = (status: number) =>
  status === 404 || status === 408 || status === 429 || status >= 500;

async function post(
  config: { webhookUrl: string; signingSecret: string },
  payload: LoanEventPayload,
): Promise<Outcome> {
  const body = JSON.stringify(payload);
  try {
    const response = await fetch(config.webhookUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(await signedHeaders(config.signingSecret, body)),
      },
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (response.ok) return { outcome: "delivered" };
    const error = `n8n responded with HTTP ${response.status}`;
    return { outcome: isRetryable(response.status) ? "retry" : "failed", error };
  } catch (err) {
    const error = err instanceof Error ? err.message : "Network error";
    return { outcome: "retry", error: `Could not reach n8n: ${error}` };
  }
}

export const deliver = internalAction({
  args: { notificationId: v.id("notifications") },
  handler: async (ctx, { notificationId }) => {
    const prepared = await ctx.runQuery(internal.automation.notifications.prepare, {
      notificationId,
    });
    if (prepared.kind === "settled") return;

    if (prepared.kind === "skip") {
      await ctx.runMutation(internal.automation.notifications.settle, {
        notificationId,
        outcome: "skipped",
        error: prepared.reason,
      });
      return;
    }

    const config = outboundConfig();
    if (!config) {
      await ctx.runMutation(internal.automation.notifications.settle, {
        notificationId,
        outcome: "skipped",
        error: "Notifications are not connected on this deployment.",
      });
      return;
    }

    const result = await post(config, prepared.payload);
    await ctx.runMutation(internal.automation.notifications.settle, {
      notificationId,
      ...result,
    });
  },
});

export const settle = internalMutation({
  args: {
    notificationId: v.id("notifications"),
    outcome: outcomeValidator,
    error: v.optional(v.string()),
  },
  handler: async (ctx, { notificationId, outcome, error }) => {
    const notification = await ctx.db.get(notificationId);
    if (!notification || notification.status !== "pending") return;

    const now = Date.now();
    if (outcome === "skipped") {
      await ctx.db.patch(notificationId, { status: "skipped", lastError: error, settledAt: now });
      return;
    }

    const attempts = notification.attempts + 1;
    if (outcome === "delivered") {
      await ctx.db.patch(notificationId, {
        status: "delivered",
        attempts,
        lastError: undefined,
        nextAttemptAt: undefined,
        settledAt: now,
      });
      return;
    }

    if (outcome === "retry" && attempts < MAX_ATTEMPTS) {
      const base = RETRY_DELAYS_MS[Math.min(attempts - 1, RETRY_DELAYS_MS.length - 1)];
      const delay = Math.round(base * (0.8 + Math.random() * 0.4));
      await ctx.db.patch(notificationId, {
        attempts,
        lastError: error,
        nextAttemptAt: now + delay,
      });
      await ctx.scheduler.runAfter(delay, internal.automation.notifications.deliver, {
        notificationId,
      });
      return;
    }

    await ctx.db.patch(notificationId, {
      status: "failed",
      attempts,
      lastError: error,
      nextAttemptAt: undefined,
      settledAt: now,
    });
  },
});
