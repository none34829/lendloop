#!/usr/bin/env node
// Seeds a demo neighborhood: five Clerk test accounts plus their listings and
// loan history in Convex.
//
//   pnpm seed            local deployment (reads .env.local)
//   pnpm seed --prod     production deployment
//
// Accounts use Clerk test addresses ("+clerk_test"). They share the password
// below, any verification code Clerk asks for is 424242 on development
// instances, and they never receive mail.

import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { existsSync, readFileSync } from "node:fs";
import { parse } from "dotenv";

const convexCli = fileURLToPath(new URL("../node_modules/convex/bin/main.js", import.meta.url));
const prod = process.argv.includes("--prod");
const DEMO_PASSWORD = "LendLoop-demo-2026";
const env = {
  ...(existsSync(".env.local") ? parse(readFileSync(".env.local")) : {}),
  ...process.env,
};
const secretKey = env.CLERK_SECRET_KEY;
const publishableKey = env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
if (!secretKey || !publishableKey) {
  console.error("CLERK_SECRET_KEY and NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY are required.");
  process.exit(1);
}
const issuer = `https://${Buffer.from(publishableKey.split("_")[2], "base64").toString().replace(/\$$/, "")}`;

const PEOPLE = [
  { key: "maya", first: "Maya", last: "Okafor", role: "user", trusted: true },
  { key: "sam", first: "Sam", last: "Lindqvist", role: "user", trusted: false },
  { key: "priya", first: "Priya", last: "Raman", role: "user", trusted: false },
  { key: "theo", first: "Theo", last: "Brandt", role: "user", trusted: true },
  { key: "avery", first: "Avery", last: "Chen", role: "admin", trusted: false },
];

async function clerk(path, init = {}) {
  const response = await fetch(`https://api.clerk.com/v1${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${secretKey}`, "Content-Type": "application/json" },
  });
  const body = await response.json();
  if (!response.ok) throw new Error(`Clerk ${path}: ${JSON.stringify(body.errors ?? body)}`);
  return body;
}

async function ensureClerkUser(person, index) {
  const email = `${person.key}+clerk_test@example.com`;
  const [existing] = await clerk(`/users?email_address=${encodeURIComponent(email)}`);
  if (existing) {
    await clerk(`/users/${existing.id}`, {
      method: "PATCH",
      body: JSON.stringify({ password: DEMO_PASSWORD }),
    });
    return { id: existing.id, email };
  }

  const created = await clerk("/users", {
    method: "POST",
    body: JSON.stringify({
      email_address: [email],
      // Reserved test numbers (+1 555 555 01xx) also verify with 424242.
      phone_number: [`+1555555${String(100 + index).padStart(4, "0")}`],
      username: `${person.key}_demo`,
      first_name: person.first,
      last_name: person.last,
      password: DEMO_PASSWORD,
    }),
  });
  return { id: created.id, email };
}

const people = [];
for (const [index, person] of PEOPLE.entries()) {
  const { id, email } = await ensureClerkUser(person, index);
  people.push({
    key: person.key,
    clerkUserId: id,
    name: `${person.first} ${person.last}`,
    firstName: person.first,
    email,
    role: person.role,
    trusted: person.trusted,
  });
  console.log(`✓ ${email}${person.role === "admin" ? " (admin)" : ""}`);
}

const result = execFileSync(
  process.execPath,
  [convexCli, "run", ...(prod ? ["--prod"] : []), "seed:demo", JSON.stringify({ issuer, people })],
  { encoding: "utf8" },
);
console.log(`✓ Convex: ${result.trim()}`);
console.log(`\nSign in as any of them with the password ${DEMO_PASSWORD} (code 424242 if asked).`);
