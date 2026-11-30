import { expect, test, type Page } from "@playwright/test";
import { signInAs, signOut } from "./helpers";

// Not a test of behavior: regenerates the images in docs/screenshots.
//   pnpm test:e2e --project=screenshots

const OUT = "docs/screenshots";

async function shoot(page: Page, name: string, fullPage = true) {
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage });
}

test("capture screens", async ({ page }) => {
  test.setTimeout(300_000);

  await page.goto("/");
  await expect(page.getByText("Ready to borrow today")).toBeVisible();
  await shoot(page, "landing");

  await page.goto("/sign-in");
  await expect(page.getByText("Welcome back to LendLoop")).toBeVisible();
  await shoot(page, "sign-in", false);

  await signInAs(page, "maya");
  await page.goto("/tools");
  await expect(page.getByRole("link", { name: /Four-person tent/ })).toBeVisible();
  await shoot(page, "board");

  await page.getByRole("link", { name: /Hedge trimmer/ }).click();
  await expect(page.getByRole("heading", { name: "Borrow it" })).toBeVisible();
  await shoot(page, "tool-detail", false);

  await page.goto("/listings");
  await expect(page.getByRole("heading", { name: "Your corner of the shelf" })).toBeVisible();
  await expect(page.locator("article").first()).toBeVisible();
  await shoot(page, "listings");

  await page.goto("/incoming");
  await expect(page.getByRole("heading", { name: "Requests for your things" })).toBeVisible();
  await expect(page.locator("article").first()).toBeVisible();
  await shoot(page, "incoming");

  await signOut(page);
  await signInAs(page, "priya");
  await page.goto("/requests");
  await expect(page.getByText(/Overdue since/).first()).toBeVisible();
  await shoot(page, "requests");

  await signOut(page);
  await signInAs(page, "avery");
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Keeping the board healthy" })).toBeVisible();
  await expect(page.locator("tbody tr").first()).toBeVisible();
  await shoot(page, "admin-loans");
  await page.getByRole("tab", { name: "Automation" }).click();
  await expect(page.getByText("Overdue sweep")).toBeVisible();
  await shoot(page, "admin-automation");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/tools");
  await expect(page.getByRole("link", { name: /Four-person tent/ })).toBeVisible();
  await shoot(page, "mobile-board", false);
});
