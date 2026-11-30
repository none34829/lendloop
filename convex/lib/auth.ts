import type { UserIdentity } from "convex/server";
import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { fail } from "./errors";

export type Viewer = Doc<"users">;

export async function requireIdentity(ctx: QueryCtx): Promise<UserIdentity> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) fail("UNAUTHENTICATED", "Sign in to continue.");
  return identity;
}

export async function getViewer(ctx: QueryCtx): Promise<Viewer | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  return await ctx.db
    .query("users")
    .withIndex("by_token", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
}

export async function requireViewer(ctx: QueryCtx): Promise<Viewer> {
  const viewer = await getViewer(ctx);
  if (!viewer) fail("UNAUTHENTICATED", "Sign in to continue.");
  return viewer;
}

export async function requireAdmin(ctx: QueryCtx): Promise<Viewer> {
  const viewer = await requireViewer(ctx);
  if (viewer.role !== "admin") fail("FORBIDDEN", "Only admins can do that.");
  return viewer;
}

/**
 * Profile fields come from the Clerk-signed JWT. The role is deliberately never
 * read from the token: it only changes through an internal mutation.
 */
export function profileFromIdentity(identity: UserIdentity) {
  const email = identity.emailVerified && identity.email ? identity.email.toLowerCase() : undefined;
  const name =
    identity.name?.trim() ||
    identity.givenName?.trim() ||
    (email ? nameFromEmail(email) : "Neighbor");
  const firstName = identity.givenName?.trim() || name.split(/\s+/)[0];
  return { name, firstName, email, imageUrl: identity.pictureUrl };
}

/** For sign-ups without a name: "robin.hood@example.com" → "Robin". */
function nameFromEmail(email: string) {
  const handle = email.split("@")[0].split(/[._+-]/)[0] || "neighbor";
  return handle.charAt(0).toUpperCase() + handle.slice(1);
}
