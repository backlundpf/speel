import { test, expect } from "@playwright/test";
import { openApp } from "./harness";

test("the default view lists open projects and leaves completed ones out", async ({
  page,
}) => {
  await openApp(page, "");
  const table = page.locator('[data-feature="portfolio.table"]');
  await expect(table.getByText("Intranet refresh")).toBeVisible();
  await expect(table.getByText("Vendor audit")).toBeVisible();
  await expect(table.getByText("Legacy archive")).toHaveCount(0);
});

test("the All projects view includes completed projects", async ({ page }) => {
  await openApp(page, "");
  await page.getByRole("button", { name: /Open projects/ }).click();
  await page.getByRole("menuitemcheckbox", { name: "All projects" }).click();
  await expect(
    page
      .locator('[data-feature="portfolio.table"]')
      .getByText("Legacy archive"),
  ).toBeVisible();
});

test("an overdue project reads Late", async ({ page }) => {
  await openApp(page, "");
  const row = page.getByRole("row").filter({ hasText: "Vendor audit" });
  await expect(row.getByText("Late", { exact: true })).toBeVisible();
});

test("a link to a project that does not exist opens the portfolio, not a dialog", async ({
  page,
}) => {
  await openApp(page, "?project=999");
  await expect(
    page
      .locator('[data-feature="portfolio.table"]')
      .getByText("Intranet refresh"),
  ).toBeVisible();
  await expect(page).not.toHaveURL(/project=/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a link to a project opens it", async ({ page }) => {
  await openApp(page, "?project=1");
  // Attached rather than visible: Fluent's modal root has no box of its own off SharePoint.
  await expect(
    page.getByRole("dialog", { name: "Intranet refresh" }),
  ).toBeAttached();
  await expect(page).toHaveURL(/project=1/);
});

test("New project is offered", async ({ page }) => {
  await openApp(page, "");
  await expect(page.getByRole("button", { name: "New project" })).toBeVisible();
});

test("grouping by status folds the rows under status headers", async ({
  page,
}) => {
  await openApp(page, "?g=status");
  const table = page.locator('[data-feature="portfolio.table"]');
  await expect(
    table.getByRole("row").filter({ hasText: /Active.*\(2\)|Active\s*2/ }),
  ).toHaveCount(1);
});
