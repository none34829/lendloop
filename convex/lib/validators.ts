import { v } from "convex/values";
import { CATEGORIES, CONDITIONS, LOAN_EVENTS, LOAN_STATUSES } from "./constants";

const literals = <T extends string>(values: readonly T[]) =>
  v.union(...values.map((value) => v.literal(value)));

export const categoryValidator = literals(CATEGORIES.map((c) => c.value));
export const conditionValidator = literals(CONDITIONS.map((c) => c.value));
export const loanStatusValidator = literals(LOAN_STATUSES);
export const loanEventValidator = literals(LOAN_EVENTS);

export const roleValidator = v.union(v.literal("user"), v.literal("admin"));

export const notificationStatusValidator = v.union(
  v.literal("pending"),
  v.literal("delivered"),
  v.literal("failed"),
  v.literal("skipped"),
);

export const reminderStatusValidator = v.union(v.literal("sent"), v.literal("failed"));
