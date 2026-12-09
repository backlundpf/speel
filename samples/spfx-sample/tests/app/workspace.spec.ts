import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./harness";

const sections = (page: Page) =>
  page.getByRole("navigation", { name: "Project sections" });
const historyLength = (page: Page) => page.evaluate(() => history.length);

test("a project link opens its workspace on the Overview", async ({ page }) => {
  await openApp(page, "?project=1");
  await expect(
    page.getByRole("heading", { name: "Intranet refresh" }),
  ).toBeVisible();
  await expect(
    sections(page).getByRole("button", { name: "Overview" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page.getByText("Replace the intranet home page")).toBeVisible();
});

test("switching section names it in the URL without adding a Back step", async ({
  page,
}) => {
  await openApp(page, "?project=1");
  await expect(sections(page)).toBeVisible();
  const before = await historyLength(page);
  await sections(page).getByRole("button", { name: "Tasks" }).click();
  await expect(page).toHaveURL(/tab=tasks/);
  await expect(
    sections(page).getByRole("button", { name: "Tasks" }),
  ).toHaveAttribute("aria-current", "page");
  expect(await historyLength(page)).toBe(before);
});

test("opening a project from the portfolio adds one Back step", async ({
  page,
}) => {
  await openApp(page, "");
  const table = page.locator('[data-feature="portfolio.table"]');
  await expect(table.getByText("Intranet refresh")).toBeVisible();
  const before = await historyLength(page);
  await table.getByRole("link", { name: "Intranet refresh" }).click();
  await expect(
    page.getByRole("heading", { name: "Intranet refresh" }),
  ).toBeVisible();
  expect(await historyLength(page)).toBe(before + 1);
  await page.goBack();
  await expect(table.getByText("Vendor audit")).toBeVisible();
  await expect(page).not.toHaveURL(/project=/);
});

test("All projects returns to the portfolio", async ({ page }) => {
  await openApp(page, "?project=1");
  await page.getByRole("link", { name: "All projects" }).click();
  await expect(
    page.locator('[data-feature="portfolio.table"]').getByText("Vendor audit"),
  ).toBeVisible();
});

test("an unknown section opens the Overview", async ({ page }) => {
  await openApp(page, "?project=1&tab=bogus");
  await expect(
    sections(page).getByRole("button", { name: "Overview" }),
  ).toHaveAttribute("aria-current", "page");
});

test("editing in the Overview saves and retitles the workspace", async ({
  page,
}) => {
  await openApp(page, "?project=1");
  const overview = page.locator('[data-feature="workspace.overview"]');
  await overview.getByRole("button", { name: "Edit" }).click();
  const title = overview.getByRole("textbox", { name: "Title" });
  await title.fill("Intranet refresh 2");
  await overview.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Project saved")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Intranet refresh 2" }),
  ).toBeVisible();
});

test("Back to a project deleted since opens the portfolio, not a stale copy", async ({
  page,
}) => {
  await openApp(page, "?project=2");
  await expect(
    page.getByRole("heading", { name: "Vendor audit" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "All projects" }).click();
  const table = page.locator('[data-feature="portfolio.table"]');
  await table
    .getByRole("row")
    .filter({ hasText: "Vendor audit" })
    .getByRole("button", { name: "Delete" })
    .click();
  await page
    .getByRole("dialog", { name: "Delete project?" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(page.getByText("Project deleted")).toBeVisible();
  await page.goBack();
  await expect(table.getByText("Intranet refresh")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Vendor audit" })).toHaveCount(
    0,
  );
  await expect(page).not.toHaveURL(/project=/);
});

test("a project link shows the project's owner in the header", async ({
  page,
}) => {
  await openApp(page, "?project=1");
  await expect(page.getByText("Owner: Avery Park")).toBeVisible();
});

test("a link to a project that does not exist drops its section too", async ({
  page,
}) => {
  await openApp(page, "?project=999&tab=files");
  await expect(page.locator('[data-feature="portfolio.table"]')).toBeVisible();
  await expect
    .poll(() => new URL(page.url()).searchParams.has("tab"))
    .toBe(false);
});
