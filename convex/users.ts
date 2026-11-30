import { getViewer, profileFromIdentity } from "./lib/auth";
import { identityMutation, publicQuery } from "./lib/functions";

export const me = publicQuery({
  args: {},
  handler: async (ctx) => {
    const viewer = await getViewer(ctx);
    if (!viewer) return null;
    return {
      _id: viewer._id,
      name: viewer.name,
      firstName: viewer.firstName,
      role: viewer.role,
      isTrusted: viewer.trustedAt !== undefined,
      hasEmail: viewer.email !== undefined,
    };
  },
});

/** Called by the client after sign-in to create or refresh the user's row. */
export const sync = identityMutation({
  args: {},
  handler: async (ctx) => {
    const profile = profileFromIdentity(ctx.identity);
    const existing = await ctx.db
      .query("users")
      .withIndex("by_token", (q) => q.eq("tokenIdentifier", ctx.identity.tokenIdentifier))
      .unique();

    if (!existing) {
      return await ctx.db.insert("users", {
        tokenIdentifier: ctx.identity.tokenIdentifier,
        ...profile,
        role: "user",
      });
    }

    const changed = (Object.keys(profile) as (keyof typeof profile)[]).some(
      (key) => existing[key] !== profile[key],
    );
    if (changed) await ctx.db.patch(existing._id, profile);
    return existing._id;
  },
});
