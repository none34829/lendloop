import { clerk, setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, type Page } from "@playwright/test";

export type Neighbor = "maya" | "sam" | "priya" | "theo" | "avery";

export async function signInAs(page: Page, who: Neighbor | { email: string }) {
  await setupClerkTestingToken({ page });
  await page.goto("/");
  const identifier = typeof who === "string" ? `${who}+clerk_test@example.com` : who.email;
  await clerk.signIn({ page, signInParams: { strategy: "email_code", identifier } });
}

async function clerkApi(path: string, init: RequestInit = {}) {
  const response = await fetch(`https://api.clerk.com/v1${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${process.env.CLERK_SECRET_KEY}`,
      "Content-Type": "application/json",
    },
  });
  if (!response.ok) throw new Error(`Clerk ${path}: ${response.status} ${await response.text()}`);
  return response.json();
}

/** A throwaway Clerk test account for first-visit flows. Call `remove` when done. */
export async function createMember(firstName: string) {
  const tag = `${firstName.toLowerCase()}${Date.now().toString(36)}`;
  const email = `${tag}+clerk_test@example.com`;
  const user = await clerkApi("/users", {
    method: "POST",
    body: JSON.stringify({
      email_address: [email],
      phone_number: [`+1555555${String(150 + Math.floor(Math.random() * 49)).padStart(4, "0")}`],
      username: tag,
      first_name: firstName,
      password: `Pw-${crypto.randomUUID()}`,
    }),
  });
  return { email, remove: () => clerkApi(`/users/${user.id}`, { method: "DELETE" }) };
}

export async function signOut(page: Page) {
  await clerk.signOut({ page });
}

const MAILPIT = process.env.MAILPIT_URL ?? "http://localhost:8025";

type MailpitMessage = { Subject: string; To: { Address: string }[] };

/** Waits for an email to land in Mailpit (sent by the n8n workflow). */
export async function expectEmail(to: string, subject: string | RegExp) {
  await expect
    .poll(
      async () => {
        const response = await fetch(`${MAILPIT}/api/v1/messages?limit=50`);
        const { messages } = (await response.json()) as { messages: MailpitMessage[] };
        return messages.some(
          (m) =>
            m.To.some((t) => t.Address === to) &&
            (typeof subject === "string" ? m.Subject === subject : subject.test(m.Subject)),
        );
      },
      { timeout: 45_000, message: `email to ${to}: ${subject}` },
    )
    .toBe(true);
}

export const isoDay = (offset: number) => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
};
