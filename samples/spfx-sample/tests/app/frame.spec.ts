import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./harness";

/** The app root's width and its column's, read in one go. */
const widths = (page: Page) =>
  page.evaluate(() => {
    const app = document.querySelector(".pt-app")!;
    const column = document.getElementById("column")!;
    return {
      app: app.getBoundingClientRect().width,
      column: column.getBoundingClientRect().width,
    };
  });

// A column of a fixed width whose child (the app root) would otherwise be sized to its
// content: a flex row's item, or a grid item that starts at its own width.
for (const host of ["flex", "grid"] as const) {
  for (const w of [720, 1040, 1440]) {
    test(`the app fills a ${w}px column in a ${host} host`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: w + 200, height: 900 });
      await openApp(page, `?host=${host}&w=${w}`);
      await expect(
        page
          .locator('[data-feature="portfolio.table"]')
          .getByText("Vendor audit"),
      ).toBeVisible();
      expect((await widths(page)).app).toBeCloseTo(w, 0);
      // A workspace's content is narrower than a table: still the whole column.
      await openApp(page, `?host=${host}&w=${w}&project=1`);
      await expect(
        page.getByRole("heading", { name: "Intranet refresh", level: 2 }),
      ).toBeVisible();
      const { app, column } = await widths(page);
      expect(app).toBeCloseTo(column, 0);
    });
  }
}

test("the shadcn tokens stay inside the shadcn skin", async ({ page }) => {
  await openApp(page, "?showcase=1&skin=shadcn");
  const read = (sel: string) =>
    page.evaluate(
      (s) =>
        getComputedStyle(document.querySelector(s)!)
          .getPropertyValue("--card")
          .trim(),
      sel,
    );
  await expect(page.locator(".speel-shadcn").first()).toBeAttached();
  expect(await read("html")).toBe("");
  expect(await read(".speel-shadcn")).not.toBe("");
});

test("the Fluent skin reads its tokens from the theme", async ({ page }) => {
  await openApp(page, "");
  const border = await page.evaluate(() =>
    getComputedStyle(document.querySelector(".pt-app")!)
      .getPropertyValue("--border")
      .trim(),
  );
  expect(border).not.toBe("");
});
