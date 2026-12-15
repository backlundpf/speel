import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./harness";

// The portal's workspace in a SharePoint-like column (`?host=page&w=`): it fills the column,
// pushes nothing sideways, and every section stays reachable — beside the others, or from
// the tab strip's overflow menu when the column is narrow.

/** The app root's width, its column's, and how far anything reaches past the column. */
const widths = (page: Page) =>
  page.evaluate(() => {
    const app = document.querySelector(".pt-app")!;
    const column = document.getElementById("column")!;
    return {
      app: app.getBoundingClientRect().width,
      column: column.getBoundingClientRect().width,
      overflow: Math.max(
        column.scrollWidth - column.clientWidth,
        document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    };
  });

const SECTIONS = ["Overview", "Milestones", "Tasks", "Files", "Status"];

/** Opens a section from the strip, or — when it has overflowed — from the strip's menu. */
async function openSection(page: Page, label: string): Promise<void> {
  const strip = page.getByRole("tablist", { name: "Project sections" });
  const tab = strip.getByRole("tab", { name: label, exact: true });
  if (await tab.isVisible()) await tab.click();
  else {
    await strip.getByRole("tab", { name: "More sections" }).click();
    await page.getByRole("menuitem", { name: label, exact: true }).click();
  }
}

for (const [viewport, w] of [
  [1280, 1040],
  [1280, 894],
  [920, 720],
  [400, 360],
] as const) {
  test(`the portal workspace fits a ${w}px column, every section reachable`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: viewport, height: 900 });
    await openApp(page, `?portal=1&host=page&w=${w}`);
    await page.getByRole("link", { name: "Contoso portal site" }).click();
    await expect(
      page.getByRole("heading", { name: "Contoso portal site", level: 2 }),
    ).toBeVisible();
    for (const label of SECTIONS) {
      await openSection(page, label);
      await expect(page).toHaveURL(
        label === "Overview"
          ? /^(?!.*tab=)/
          : new RegExp(`tab=${label.toLowerCase()}`),
      );
      await expect(page.locator(".ms-Spinner")).toHaveCount(0);
      const { app, column, overflow } = await widths(page);
      expect(app, label).toBeCloseTo(column, 0);
      expect(overflow, label).toBeLessThanOrEqual(0);
    }
  });
}
