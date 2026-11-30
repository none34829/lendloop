import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

/**
 * What one neighbor may see about another: first name and the trusted badge.
 * No surname, email, or photo leaves the server through this shape.
 */
export type Neighbor = { _id: Id<"users">; firstName: string; isTrusted: boolean };

export function toNeighbor(user: Doc<"users">): Neighbor {
  return { _id: user._id, firstName: user.firstName, isTrusted: user.trustedAt !== undefined };
}

export function createUserLoader(ctx: QueryCtx) {
  const cache = new Map<Id<"users">, Promise<Doc<"users"> | null>>();
  return (id: Id<"users">) => {
    let pending = cache.get(id);
    if (!pending) {
      pending = ctx.db.get(id);
      cache.set(id, pending);
    }
    return pending;
  };
}

export async function requireUserDoc(load: ReturnType<typeof createUserLoader>, id: Id<"users">) {
  const user = await load(id);
  if (!user) throw new Error(`User ${id} is missing`);
  return user;
}
