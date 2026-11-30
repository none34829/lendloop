import { clerk, setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, type Page } from "@playwright/test";

export type Neighbor = "maya" | "sam" | "priya" | "theo" | "avery";

export async function signInAs(page: Page, who: Neighbor) {
  await setupClerkTestingToken({ page });
  await page.goto("/");
  await clerk.signIn({
    page,
    signInParams: { strategy: "email_code", identifier: `${who}+clerk_test@example.com` },
  });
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
