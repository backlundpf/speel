import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./harness";

const badges = (page: Page) => page.locator('[data-showcase="badge"]');
const panel = (page: Page) =>
  page.getByRole("complementary", { name: "Showcase" });

test("off by default: no badge, no panel, no skin picker", async ({ page }) => {
  await openApp(page, "");
  await expect(page.getByRole("button", { name: "New project" })).toBeVisible();
  await expect(page.locator("[data-showcase]")).toHaveCount(0);
  await expect(page.getByText("Skin", { exact: true })).toHaveCount(0);
});

test("?showcase=1 marks the app's features, and a badge explains one", async ({
  page,
}) => {
  await openApp(page, "?showcase=1");
  await expect(badges(page)).not.toHaveCount(0);
  expect(await badges(page).count()).toBeGreaterThanOrEqual(3);
  await page
    .getByRole("button", { name: "How this is built: Saved and shared views" })
    .click();
  await expect(panel(page)).toContainText("useTableViews");
  await expect(
    panel(page).getByRole("link", { name: /table-views\.md/ }),
  ).toHaveAttribute("href", /packages\/speel-react\/docs\/table-views\.md$/);
});

test("the panel's skin picker re-skins the app and keeps the place", async ({
  page,
}) => {
  await openApp(page, "?showcase=1");
  await page
    .getByRole("button", { name: "How this is built: Projects table" })
    .click();
  await panel(page).getByRole("combobox", { name: "Skin" }).click();
  await page.getByRole("option", { name: "shadcn/ui" }).click();
  await expect(
    page
      .locator(".speel-shadcn")
      .getByRole("heading", { name: "Project Tracker" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/showcase=1/);
  await expect(page).toHaveURL(/skin=shadcn/);
});

test("a shadcn link to a project opens it in the shadcn skin", async ({
  page,
}) => {
  await openApp(page, "?showcase=1&skin=shadcn&project=1");
  await expect(
    page.locator(".speel-shadcn").getByRole("heading", {
      name: "Project Tracker",
    }),
  ).toBeVisible();
  await expect(
    page
      .locator(".speel-shadcn")
      .getByRole("tablist", { name: "Project sections" }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("Ctrl+Shift+F2 turns the showcase on and off", async ({ page }) => {
  await openApp(page, "");
  await page.keyboard.press("Control+Shift+F2");
  await expect(badges(page)).not.toHaveCount(0);
  await page.keyboard.press("Control+Shift+F2");
  await expect(page.locator("[data-showcase]")).toHaveCount(0);
});

test("the skin is ignored while the showcase is off", async ({ page }) => {
  await openApp(page, "?skin=shadcn");
  await expect(
    page.getByRole("heading", { name: "Project Tracker" }),
  ).toBeVisible();
  await expect(page.locator(".speel-shadcn")).toHaveCount(0);
});

test("a marker for an area at the page's right edge stays on the page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openApp(page, "?project=1&tab=risks&showcase=1&skin=shadcn");
  await page
    .locator('[data-feature="risks.table"]')
    .getByRole("button", { name: "Vendor delays" })
    .click();
  // A panel slides in from the right edge: its areas' markers must not land past it.
  await expect(page.getByRole("region", { name: "Mitigations" })).toBeVisible();
  await page.waitForTimeout(1000);
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
