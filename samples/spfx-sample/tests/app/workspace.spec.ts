import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./harness";

const sections = (page: Page) =>
  page.getByRole("tablist", { name: "Project sections" });
const tab = (page: Page, name: string) =>
  sections(page).getByRole("tab", { name, exact: true });
const header = (page: Page) =>
  page.locator('[data-feature="workspace.header"]');
const historyLength = (page: Page) => page.evaluate(() => history.length);
const portfolio = (page: Page) =>
  page.locator('[data-feature="portfolio.table"]');

test("a project link opens its workspace on the Overview", async ({ page }) => {
  await openApp(page, "?project=1");
  await expect(
    page.getByRole("heading", { name: "Intranet refresh", level: 2 }),
  ).toBeVisible();
  await expect(tab(page, "Overview")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel", { name: "Overview" })).toContainText(
    "Replace the intranet home page",
  );
});

test("the header shows status, health and the project's facts", async ({
  page,
}) => {
  await openApp(page, "?project=1");
  const h = header(page);
  await expect(h.locator(".pt-pill")).toHaveText("Active");
  await expect(h.getByText("On track", { exact: true })).toBeVisible();
  const facts = h.getByRole("list", { name: "Project facts" });
  await expect(facts).toContainText("Avery Park");
  await expect(facts).toContainText("Due");
  await expect(facts).toContainText("Priority");
  await expect(facts).toContainText("Medium");
  await expect(facts).toContainText("Northwind rollout");
});

test("switching section names it in the URL without adding a Back step", async ({
  page,
}) => {
  await openApp(page, "?project=1");
  await expect(sections(page)).toBeVisible();
  const before = await historyLength(page);
  await tab(page, "Tasks").click();
  await expect(page).toHaveURL(/tab=tasks/);
  await expect(tab(page, "Tasks")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel", { name: "Tasks" })).toBeVisible();
  expect(await historyLength(page)).toBe(before);
});

test("the sections work from the keyboard", async ({ page }) => {
  await openApp(page, "?project=1");
  await tab(page, "Overview").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, "Milestones")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/tab=milestones/);
  await expect(tab(page, "Milestones")).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

test("opening a project from the portfolio adds one Back step", async ({
  page,
}) => {
  await openApp(page, "");
  await expect(portfolio(page).getByText("Intranet refresh")).toBeVisible();
  const before = await historyLength(page);
  await portfolio(page).getByRole("link", { name: "Intranet refresh" }).click();
  await expect(
    page.getByRole("heading", { name: "Intranet refresh", level: 2 }),
  ).toBeVisible();
  expect(await historyLength(page)).toBe(before + 1);
  await page.goBack();
  await expect(portfolio(page).getByText("Vendor audit")).toBeVisible();
  await expect(page).not.toHaveURL(/project=/);
});

test("the Projects breadcrumb returns to the portfolio", async ({ page }) => {
  await openApp(page, "?project=1");
  await page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("link", { name: "Projects" })
    .click();
  await expect(portfolio(page).getByText("Vendor audit")).toBeVisible();
});

test("an unknown section opens the Overview", async ({ page }) => {
  await openApp(page, "?project=1&tab=bogus");
  await expect(tab(page, "Overview")).toHaveAttribute("aria-selected", "true");
});

test("Edit project changes the project in a panel and retitles the workspace", async ({
  page,
}) => {
  await openApp(page, "?project=1");
  await header(page).getByRole("button", { name: "Edit project" }).click();
  const form = page.getByRole("dialog", { name: "Edit: Intranet refresh" });
  await form.getByRole("textbox", { name: "Title" }).fill("Intranet refresh 2");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Project saved")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Intranet refresh 2", level: 2 }),
  ).toBeVisible();
});

test("More › Delete project asks, deletes, and returns to the portfolio", async ({
  page,
}) => {
  await openApp(page, "?project=2");
  await header(page)
    .getByRole("button", { name: "More project actions" })
    .click();
  await page.getByRole("menuitem", { name: "Delete project" }).click();
  await page
    .getByRole("dialog", { name: "Delete project?" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(page.getByText("Project deleted")).toBeVisible();
  await expect(portfolio(page).getByText("Intranet refresh")).toBeVisible();
  await expect(portfolio(page).getByText("Vendor audit")).toHaveCount(0);
  await expect(page).not.toHaveURL(/project=/);
});

test("More › Copy link copies the project's link", async ({ page }) => {
  // app.test is not a secure origin, so the page has no clipboard: stand one in.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          (window as unknown as { __copied: string }).__copied = text;
        },
      },
    });
  });
  await openApp(page, "?project=1&tab=files");
  await header(page)
    .getByRole("button", { name: "More project actions" })
    .click();
  await page.getByRole("menuitem", { name: "Copy link" }).click();
  await expect(page.getByText("Link copied")).toBeVisible();
  const copied = await page.evaluate(
    () => (window as unknown as { __copied: string }).__copied,
  );
  expect(copied).toMatch(/[?&]project=1(&|$)/);
  expect(copied).not.toMatch(/tab=/);
});

test("Back to a project deleted since opens the portfolio, not a stale copy", async ({
  page,
}) => {
  await openApp(page, "?project=2");
  await expect(
    page.getByRole("heading", { name: "Vendor audit", level: 2 }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("link", { name: "Projects" })
    .click();
  await portfolio(page)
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
  await expect(portfolio(page).getByText("Intranet refresh")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Vendor audit", level: 2 }),
  ).toHaveCount(0);
  await expect(page).not.toHaveURL(/project=/);
});

test("a link to a project that does not exist drops its section too", async ({
  page,
}) => {
  await openApp(page, "?project=999&tab=files");
  await expect(portfolio(page)).toBeVisible();
  await expect
    .poll(() => new URL(page.url()).searchParams.has("tab"))
    .toBe(false);
});
