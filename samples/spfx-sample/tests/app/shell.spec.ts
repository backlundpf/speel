import { test, expect } from "@playwright/test";
import { openApp } from "./harness";

test("a bare URL opens Projects, marked current in the navigation", async ({
  page,
}) => {
  await openApp(page, "");
  const nav = page.getByRole("navigation");
  await expect(nav.getByRole("button", { name: "Projects" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("an unknown view opens Projects rather than nothing", async ({ page }) => {
  await openApp(page, "?view=bogus");
  await expect(
    page.getByRole("navigation").getByRole("button", { name: "Projects" }),
  ).toHaveAttribute("aria-current", "page");
});

test("choosing the screen already open adds no Back step", async ({ page }) => {
  await openApp(page, "");
  const before = await page.evaluate(() => history.length);
  const projects = page
    .getByRole("navigation")
    .getByRole("button", { name: "Projects" });
  await projects.click();
  await projects.click();
  expect(await page.evaluate(() => history.length)).toBe(before);
});

test("without identity the app still works, with views kept in this browser", async ({
  page,
}) => {
  await openApp(page, "?fixture=no-identity");
  await expect(
    page
      .locator('[data-feature="portfolio.table"]')
      .getByText("Intranet refresh"),
  ).toBeVisible();
});
