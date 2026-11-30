import { convexTest } from "convex-test";
import { expect } from "vitest";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { addDays, todayUtc } from "../../convex/lib/dates";
import schema from "../../convex/schema";

const modules = import.meta.glob(["../../convex/**/*.*s", "!../../convex/**/*.*.*s"]);

export const ISSUER = "https://clerk.test";

export function setup() {
  return convexTest(schema, modules);
}

export type Harness = ReturnType<typeof setup>;

export async function signUp(
  t: Harness,
  firstName: string,
  options: { role?: "admin"; email?: string | null } = {},
) {
  const subject = `user_${firstName.toLowerCase()}`;
  const email =
    options.email === undefined ? `${firstName.toLowerCase()}@example.com` : options.email;
  const as = t.withIdentity({
    subject,
    issuer: ISSUER,
    tokenIdentifier: `${ISSUER}|${subject}`,
    name: `${firstName} Example`,
    givenName: firstName,
    ...(email ? { email, emailVerified: true } : {}),
  });
  const userId = await as.mutation(api.users.sync, {});
  if (options.role) await t.run((ctx) => ctx.db.patch(userId, { role: options.role }));
  return { as, userId };
}

export type Person = Awaited<ReturnType<typeof signUp>>;

export const day = (offset: number) => addDays(todayUtc(), offset);

export async function listTool(person: Person, name = "Cordless drill") {
  return await person.as.mutation(api.tools.create, {
    name,
    category: "power-tools",
    condition: "good",
    description: "Two batteries and a charger in the case.",
  });
}

export async function insertLoan(
  t: Harness,
  fields: {
    toolId: Id<"tools">;
    ownerId: Id<"users">;
    borrowerId: Id<"users">;
    start: number;
    end: number;
    status: "pending" | "approved" | "declined" | "cancelled" | "returned";
  },
) {
  const { start, end, ...rest } = fields;
  return await t.run((ctx) =>
    ctx.db.insert("loans", { ...rest, startDate: day(start), endDate: day(end) }),
  );
}

export async function expectError(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toMatchObject({ data: { code } });
}
