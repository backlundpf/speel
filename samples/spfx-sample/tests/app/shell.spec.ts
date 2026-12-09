import { test, expect } from "@playwright/test";
import { openApp } from "./harness";

test("a bare URL opens Projects under the app's name", async ({ page }) => {
  await openApp(page, "");
  await expect(
    page.getByRole("heading", { name: "Project Tracker" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "New project" })).toBeVisible();
});

test("the screen navigation stays hidden while Projects is the only screen", async ({
  page,
}) => {
  await openApp(page, "");
  await expect(page.getByRole("button", { name: "New project" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
});

test("an unknown view opens Projects rather than nothing", async ({ page }) => {
  await openApp(page, "?view=bogus");
  await expect(page.getByRole("button", { name: "New project" })).toBeVisible();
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
