import { expect, test } from "@playwright/test";
import { createMember, expectEmail, isoDay, signInAs, signOut } from "./helpers";

// Every role's flows beyond the happy path in lendloop.spec.ts. Runs against
// the full local stack, checking each email n8n sends in Mailpit.
test.describe.configure({ mode: "serial" });

const LADDER = `Step ladder ${Date.now().toString(36)}`;
const email = (who: string) => `${who}+clerk_test@example.com`;

/** The card for LADDER requested by one neighbor, matched on their exact name. */
const cardFor = (page: import("@playwright/test").Page, name: string) =>
  page
    .locator("article", { hasText: LADDER })
    .filter({ has: page.getByText(name, { exact: true }) });

async function requestDays(page: import("@playwright/test").Page, from: number, to: number) {
  await page.goto("/tools?q=step");
  await page.getByRole("link", { name: new RegExp(LADDER) }).click();
  await expect(page.getByRole("heading", { name: "Borrow it" })).toBeVisible();
  for (const offset of from === to ? [from] : [from, to]) {
    const day = page.locator(`[data-day="${isoDay(offset)}"] button`).first();
    if (!(await day.isVisible())) await page.getByRole("button", { name: /next month/i }).click();
    await day.click();
  }
  await page.getByRole("button", { name: "Request to borrow" }).click();
  await expect(page.getByText(/Waiting for Theo to answer/)).toBeVisible();
}

test("a new member gets their account set up and sees friendly empty states", async ({ page }) => {
  const member = await createMember("Robin");
  try {
    await signInAs(page, { email: member.email });
    await page.goto("/tools");
    await expect(
      page.getByRole("heading", { name: "What the neighborhood is lending" }),
    ).toBeVisible();
    await page.goto("/listings");
    await expect(page.getByRole("heading", { name: "Nothing listed yet" })).toBeVisible();
    await page.goto("/requests");
    await expect(
      page.getByRole("heading", { name: "You haven't borrowed anything yet" }),
    ).toBeVisible();
    await page.goto("/incoming");
    await expect(page.getByRole("heading", { name: "No requests yet" })).toBeVisible();
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Admins only" })).toBeVisible();
  } finally {
    await member.remove();
  }
});

test("an owner lists, validates and edits a tool", async ({ page }) => {
  await signInAs(page, "theo");
  await page.goto("/listings");
  await page.getByRole("button", { name: "List a tool" }).click();
  const form = page.getByRole("dialog");
  await form.getByRole("button", { name: "Put it on the board" }).click();
  await expect(form.getByText("Give it a name neighbors will recognize.")).toBeVisible();
  await expect(form.getByText("Pick the closest category.")).toBeVisible();

  await form.getByLabel("What is it?").fill(LADDER);
  await form.getByText("Moving & lifting", { exact: true }).click();
  await form.getByText("Fair", { exact: true }).click();
  await form
    .getByLabel("A line about it")
    .fill("Six steps, folds flat, lives behind the garage door.");
  await form.getByRole("button", { name: "Put it on the board" }).click();

  const card = page.locator("article", { hasText: LADDER });
  await expect(card.getByText("Fair", { exact: true })).toBeVisible();
  await card.getByRole("button", { name: `Options for ${LADDER}` }).click();
  await page.getByRole("menuitem", { name: "Edit" }).click();
  const edit = page.getByRole("dialog");
  await edit.getByText("Good", { exact: true }).click();
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(card.getByText("Good", { exact: true })).toBeVisible();
});

test("the board searches, filters by category and hides what's out", async ({ page }) => {
  await signInAs(page, "maya");
  await page.goto("/tools");
  // Typing and clicking a result straight away must open it, not bounce back.
  await page.getByPlaceholder(/Search for a drill/).fill("drill");
  await page.getByRole("link", { name: /Cordless drill driver/ }).click();
  await expect(page.getByRole("heading", { name: "Cordless drill driver" })).toBeVisible();
  await page.goto("/tools");
  await page.getByPlaceholder(/Search for a drill/).fill("ladder");
  await expect(page).toHaveURL(/q=ladder/);
  await expect(page.getByRole("link", { name: /Extension ladder/ })).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(LADDER) })).toBeVisible();

  await page.getByRole("switch").click();
  await expect(page.getByRole("link", { name: /Extension ladder/ })).toHaveCount(0);
  await expect(page.getByRole("link", { name: new RegExp(LADDER) })).toBeVisible();

  await page.goto("/tools");
  await page.getByRole("button", { name: "Kitchen" }).click();
  await expect(page).toHaveURL(/category=kitchen/);
  await expect(page.getByRole("link", { name: /Stand mixer/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Extension ladder/ })).toHaveCount(0);

  await page.goto("/tools");
  await page.getByRole("link", { name: /Cordless drill driver/ }).click();
  await expect(page.getByRole("heading", { name: "This one’s yours" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Request to borrow" })).toHaveCount(0);
});

test("two neighbors want the same days: approving one declines the other", async ({ page }) => {
  await signInAs(page, "sam");
  await requestDays(page, 3, 4);
  await signOut(page);
  await signInAs(page, "priya");
  await requestDays(page, 4, 5);
  await expectEmail(email("theo"), `Priya would like to borrow your ${LADDER}`);
  await signOut(page);

  await signInAs(page, "theo");
  await page.goto("/incoming");
  const sams = cardFor(page, "Sam");
  await expect(sams.getByText(/declines 1 other request/)).toBeVisible();
  await sams.getByRole("button", { name: "Approve" }).click();
  await expect(sams.getByText(/Booked · from/)).toBeVisible();

  const priyas = cardFor(page, "Priya");
  await expect(priyas.getByText("Declined", { exact: true })).toBeVisible();
  await expect(priyas.getByText("Those dates went to another neighbor.")).toBeVisible();
  await expectEmail(email("sam"), `Theo said yes to the ${LADDER}`);
  await expectEmail(email("priya"), `Your request for the ${LADDER} wasn't approved`);
});

test("a borrower cancels an upcoming booking and the owner hears about it", async ({ page }) => {
  await signInAs(page, "sam");
  await page.goto("/requests");
  const booking = page.locator("article", { hasText: LADDER });
  await booking.getByRole("button", { name: "Cancel booking" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel booking" }).click();
  await expect(booking.getByText("Cancelled", { exact: true })).toBeVisible();
  await expectEmail(email("theo"), `Sam cancelled their request for your ${LADDER}`);
});

test("an owner declines a request politely", async ({ page }) => {
  await signInAs(page, "maya");
  await requestDays(page, 8, 9);
  await signOut(page);

  await signInAs(page, "theo");
  await page.goto("/incoming");
  const request = cardFor(page, "Maya");
  await request.getByRole("button", { name: "Decline" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Decline" }).click();
  await expect(request.getByText("Declined", { exact: true })).toBeVisible();
  await expectEmail(email("maya"), `Your request for the ${LADDER} wasn't approved`);
});

test("taking a listing down closes its open requests, but not while it's out", async ({ page }) => {
  await signInAs(page, "sam");
  await page.goto("/listings");
  const out = page.locator("article", { hasText: "Extension ladder (5m)" });
  await out.getByRole("button", { name: /Options for/ }).click();
  await page.getByRole("menuitem", { name: "Take it down" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Take it down" }).click();
  await expect(
    page.getByText("This tool is out on loan. Mark it returned before removing it.").first(),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(out).toBeVisible();
  await signOut(page);

  await signInAs(page, "maya");
  await requestDays(page, 12, 12);
  await signOut(page);

  await signInAs(page, "theo");
  await page.goto("/listings");
  const card = page.locator("article", { hasText: LADDER });
  await card.getByRole("button", { name: `Options for ${LADDER}` }).click();
  await page.getByRole("menuitem", { name: "Take it down" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Take it down" }).click();
  await expect(card).toHaveCount(0);
  await expectEmail(email("maya"), `Your request for the ${LADDER} wasn't approved`);
  await signOut(page);

  await signInAs(page, "maya");
  await page.goto("/requests");
  await expect(page.getByText("Theo took this listing down.").first()).toBeVisible();
  await page.goto("/tools?q=step");
  await expect(page.getByRole("link", { name: new RegExp(LADDER) })).toHaveCount(0);
});

test("admins filter every loan and clear failed workflow runs", async ({ page }) => {
  await signInAs(page, "avery");
  await page.goto("/admin");
  await page.getByRole("radio", { name: "Overdue" }).click();
  await expect(page.getByRole("row", { name: /Leaf blower/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Stand mixer/ })).toHaveCount(0);
  await page.getByRole("radio", { name: "Pending" }).click();
  await expect(page.getByRole("row", { name: /Stand mixer/ })).toBeVisible();

  await page.getByRole("tab", { name: "Automation" }).click();
  await expect(page.getByText("Connected to n8n")).toBeVisible();
  await expect(page.getByText(/Last ran|Hasn.t run yet/)).toBeVisible();
  const resolve = page.getByRole("button", { name: "Resolve" });
  const before = await resolve.count();
  if (before > 0) {
    await resolve.first().click();
    await expect(resolve).toHaveCount(before - 1);
  }
});

test("on a phone, the tab bar gets you everywhere", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await signInAs(page, "maya");
  await page.goto("/tools");
  const tabs = page.getByRole("navigation", { name: "Main" }).last();
  await tabs.getByRole("link", { name: "Requests" }).click();
  await expect(page).toHaveURL(/\/requests/);
  await tabs.getByRole("link", { name: "Incoming" }).click();
  await expect(page.getByRole("heading", { name: "Requests for your things" })).toBeVisible();
  await page.getByRole("button", { name: "List a tool" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
