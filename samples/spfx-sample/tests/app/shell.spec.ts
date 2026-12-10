import { test, expect } from "@playwright/test";
import { historyAdded, openApp, trackHistory } from "./harness";

test("a bare URL opens Projects under the app's name", async ({ page }) => {
  await openApp(page, "");
  await expect(
    page.getByRole("heading", { name: "Project Tracker" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "New project" })).toBeVisible();
});

test("the main navigation names Projects, Risks and Reports, and Back returns", async ({
  page,
}) => {
  await trackHistory(page);
  await openApp(page, "");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("button")).toHaveText([
    "Projects",
    "Risks",
    "Reports",
  ]);
  await expect(nav.getByRole("button", { name: "Projects" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await nav.getByRole("button", { name: "Risks" }).click();
  await expect(page).toHaveURL(/view=risks/);
  await expect(nav.getByRole("button", { name: "Risks" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.locator('[data-feature="risks.register"]')).toBeVisible();
  expect(await historyAdded(page)).toBe(1);
  await page.goBack();
  await expect(page.getByRole("button", { name: "New project" })).toBeVisible();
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

test("Reports is a place to go Back from", async ({ page }) => {
  await trackHistory(page);
  await openApp(page, "");
  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.getByRole("button", { name: "Reports" }).click();
  await expect(page).toHaveURL(/view=reports/);
  await expect(page.locator('[data-feature="reports.month"]')).toBeVisible();
  // The month it settles on replaces; only the screen change is a step.
  await expect(page).toHaveURL(/month=/);
  expect(await historyAdded(page)).toBe(1);
});
