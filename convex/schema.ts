import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  categoryValidator,
  conditionValidator,
  loanEventValidator,
  loanStatusValidator,
  notificationStatusValidator,
  reminderStatusValidator,
  roleValidator,
} from "./lib/validators";

export default defineSchema({
  users: defineTable({
    tokenIdentifier: v.string(),
    name: v.string(),
    firstName: v.string(),
    // Only stored once Clerk has verified it; used solely for notifications.
    email: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
    role: roleValidator,
    trustedAt: v.optional(v.number()),
    trustedBy: v.optional(v.id("users")),
  })
    .index("by_token", ["tokenIdentifier"])
    .index("by_email", ["email"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category: categoryValidator,
    condition: conditionValidator,
    description: v.string(),
    status: v.union(v.literal("listed"), v.literal("removed")),
    removedAt: v.optional(v.number()),
    removedBy: v.optional(v.id("users")),
    removalReason: v.optional(v.string()),
  })
    .index("by_status", ["status"])
    .index("by_status_category", ["status", "category"])
    .index("by_owner_status", ["ownerId", "status"])
    .searchIndex("search_name", { searchField: "name", filterFields: ["status", "category"] }),

  loans: defineTable({
    toolId: v.id("tools"),
    ownerId: v.id("users"),
    borrowerId: v.id("users"),
    startDate: v.string(),
    endDate: v.string(),
    note: v.optional(v.string()),
    status: loanStatusValidator,
    decidedAt: v.optional(v.number()),
    returnedAt: v.optional(v.number()),
    cancelledAt: v.optional(v.number()),
    // Set when the system, not a person, closed the request.
    closedReason: v.optional(v.string()),
  })
    .index("by_tool_status", ["toolId", "status"])
    .index("by_owner", ["ownerId"])
    .index("by_owner_status", ["ownerId", "status"])
    .index("by_borrower", ["borrowerId"])
    .index("by_borrower_status", ["borrowerId", "status"])
    .index("by_status_end", ["status", "endDate"]),

  // Transactional outbox for loan events sent to n8n. Rows hold references only;
  // the payload is assembled at delivery time so no PII is copied here.
  notifications: defineTable({
    loanId: v.id("loans"),
    event: loanEventValidator,
    recipientId: v.id("users"),
    reason: v.optional(v.string()),
    status: notificationStatusValidator,
    attempts: v.number(),
    lastError: v.optional(v.string()),
    nextAttemptAt: v.optional(v.number()),
    settledAt: v.optional(v.number()),
  })
    .index("by_loan", ["loanId"])
    .index("by_status", ["status"]),

  // Written back by the n8n overdue workflow. `key` is the idempotency key.
  reminders: defineTable({
    loanId: v.id("loans"),
    key: v.string(),
    forDate: v.string(),
    status: reminderStatusValidator,
    channel: v.string(),
    error: v.optional(v.string()),
    reports: v.number(),
    updatedAt: v.number(),
  })
    .index("by_key", ["key"])
    .index("by_loan", ["loanId"]),

  // Reported by the n8n error workflow, keyed by execution for idempotency.
  workflowFailures: defineTable({
    executionId: v.string(),
    workflow: v.string(),
    node: v.optional(v.string()),
    message: v.string(),
    executionUrl: v.optional(v.string()),
    occurredAt: v.number(),
    resolvedAt: v.optional(v.number()),
    resolvedBy: v.optional(v.id("users")),
  })
    .index("by_execution", ["executionId"])
    .index("by_resolved", ["resolvedAt"]),

  // Dead man's switch: each scheduled n8n run checks in, so a job that silently
  // stops running shows up as stale in the admin console.
  heartbeats: defineTable({
    name: v.string(),
    lastSeenAt: v.number(),
    detail: v.optional(v.string()),
  }).index("by_name", ["name"]),
});
