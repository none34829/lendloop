import { setupClerkTestingToken } from "@clerk/testing/playwright";
import { expect, test } from "@playwright/test";
import { expectEmail, isoDay, signInAs, signOut } from "./helpers";

// Runs against the full local stack: Next.js, Convex, Clerk (test accounts),
// n8n and Mailpit. Each run lists a uniquely named tool, so reruns don't clash.
test.describe.configure({ mode: "serial" });

const TOOL = `Circular saw ${Date.now().toString(36)}`;

test("signed-out visitors see names and categories, never owners", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Borrow what you need/ })).toBeVisible();

  const board = page.getByRole("list", { name: /available tool/ });
  await expect(board.getByText("Cordless drill driver")).toBeVisible();
  await expect(board.getByText("Power tools").first()).toBeVisible();
  for (const owner of ["Maya", "Sam", "Priya", "Theo"]) {
    await expect(page.getByText(owner, { exact: false })).toHaveCount(0);
  }

  await page.getByRole("link", { name: "Sign in to lend or borrow" }).click();
  await expect(page).toHaveURL(/\/sign-in/);
});

test("reviewers can sign in through the real form with the demo password", async ({ page }) => {
  await setupClerkTestingToken({ page });
  await page.goto("/sign-in");
  await expect(page.getByText("LendLoop-demo-2026")).toBeVisible();
  await page.getByLabel(/Email address/i).fill("maya+clerk_test@example.com");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel(/^Password/).fill("LendLoop-demo-2026");
  await page.getByRole("button", { name: "Continue", exact: true }).click();

  // Clerk may verify a new device with an emailed code; test addresses use 424242.
  const board = page.getByRole("heading", { name: "What the neighborhood is lending" });
  const code = page.getByLabel(/verification code|digit/i).first();
  await expect(board.or(code)).toBeVisible({ timeout: 30_000 });
  if (await code.isVisible()) await page.keyboard.type("424242");
  await expect(board).toBeVisible({ timeout: 30_000 });
});

test("app pages require signing in", async ({ page }) => {
  await page.goto("/incoming");
  await expect(page).toHaveURL(/\/sign-in/);
});

test("list → request → approve → return, with every email sent by n8n", async ({ page }) => {
  await signInAs(page, "sam");
  await page.goto("/listings");
  await page.getByRole("button", { name: "List a tool" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel("What is it?").fill(TOOL);
  await form.getByText("Power tools", { exact: true }).click();
  await form.getByText("Good", { exact: true }).click();
  await form
    .getByLabel("A line about it")
    .fill("Corded, 185mm blade. A spare blade lives in the case.");
  await form.getByRole("button", { name: "Put it on the board" }).click();
  await expect(page.getByRole("link", { name: TOOL })).toBeVisible();
  await signOut(page);

  await signInAs(page, "maya");
  await page.goto("/tools?q=circular");
  await page.getByRole("link", { name: new RegExp(TOOL) }).click();
  // A one-day loan starting today, so it can be approved and returned in one run.
  await page
    .locator(`[data-day="${isoDay(0)}"] button`)
    .first()
    .click();
  await page.getByLabel(/Anything Sam should know/).fill("Building a garden bench this weekend.");
  await page.getByRole("button", { name: "Request to borrow" }).click();
  await expect(page.getByText("Waiting for Sam to answer")).toBeVisible();
  await expectEmail("sam+clerk_test@example.com", `Maya would like to borrow your ${TOOL}`);

  await page.goto("/requests");
  const request = page.locator("article", { hasText: TOOL });
  await expect(request.getByText(/Sam was emailed about the request/)).toBeVisible();
  await signOut(page);

  await signInAs(page, "sam");
  await page.goto("/incoming");
  const incoming = page.locator("article", { hasText: TOOL });
  await expect(incoming.getByText("Building a garden bench this weekend.")).toBeVisible();
  await incoming.getByRole("button", { name: "Approve" }).click();
  await expect(incoming.getByText(/Out · due/)).toBeVisible();
  await expectEmail("maya+clerk_test@example.com", `Sam said yes to the ${TOOL}`);
  await expect(incoming.getByText(/Maya was emailed about the approval/)).toBeVisible();

  await incoming.getByRole("button", { name: "Mark returned" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Mark returned" }).click();
  await expect(incoming.getByText("Returned", { exact: true })).toBeVisible();
  await expectEmail("maya+clerk_test@example.com", `Thanks for returning the ${TOOL}`);
});

test("members can't use the admin console; admins can moderate", async ({ page }) => {
  await signInAs(page, "maya");
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Admins only" })).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Main" }).first().getByRole("link", { name: "Admin" }),
  ).toHaveCount(0);
  await signOut(page);

  await signInAs(page, "avery");
  await page.goto("/admin");
  await page.getByRole("tab", { name: "Members" }).click();
  const trusted = page.getByRole("switch", { name: /Sam Lindqvist/ });
  await expect(trusted).not.toBeChecked();
  await trusted.click();
  await expect(trusted).toBeChecked();
  await trusted.click();
  await expect(trusted).not.toBeChecked();

  await page.getByRole("tab", { name: "Listings" }).click();
  const row = page.getByRole("row", { name: new RegExp(TOOL) });
  await row.getByRole("button", { name: "Remove" }).click();
  const dialog = page.getByRole("alertdialog");
  await dialog.getByLabel("Reason").fill("Test listing from the end-to-end suite.");
  await dialog.getByRole("button", { name: "Remove listing" }).click();
  await expect(row).toHaveCount(0);

  await page.getByRole("tab", { name: "Automation" }).click();
  await expect(page.getByText("Connected to n8n")).toBeVisible();
  await expect(page.getByText("Thanks for returning", { exact: false })).toHaveCount(0);
  await expect(page.locator("li", { hasText: TOOL }).first()).toBeVisible();
});
