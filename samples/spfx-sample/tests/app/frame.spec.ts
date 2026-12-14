import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./harness";

/** The app root's width, its column's, and how far anything reaches past the column. */
const widths = (page: Page) =>
  page.evaluate(() => {
    const app = document.querySelector(".pt-app")!;
    const column = document.getElementById("column")!;
    return {
      app: app.getBoundingClientRect().width,
      column: column.getBoundingClientRect().width,
      // Nothing may push the column, or the page, sideways.
      overflow: Math.max(
        column.scrollWidth - column.clientWidth,
        document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    };
  });

// A column of a fixed width whose child (the app root) would otherwise be sized to its
// content: a flex row's item, or a grid item that starts at its own width.
for (const host of ["flex", "grid", "page"] as const) {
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
      const list = await widths(page);
      expect(list.app).toBeCloseTo(w, 0);
      expect(list.overflow).toBeLessThanOrEqual(0);
      // A workspace's content is narrower than a table: still the whole column.
      await openApp(page, `?host=${host}&w=${w}&project=1`);
      await expect(
        page.getByRole("heading", { name: "Intranet refresh", level: 2 }),
      ).toBeVisible();
      const { app, column, overflow } = await widths(page);
      expect(app).toBeCloseTo(column, 0);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
}

// The one breakpoint: at 720px of app width and under, the Overview's two columns stack.
const leftEdges = (page: Page) =>
  page.evaluate(() =>
    ["About", "Progress"].map(
      (name) =>
        [...document.querySelectorAll(".pt-card")]
          .find((c) => c.querySelector("h3")?.textContent === name)!
          .getBoundingClientRect().left,
    ),
  );
for (const [w, stacked] of [
  [700, true],
  [1040, false],
] as const) {
  test(`the Overview ${stacked ? "stacks" : "keeps two columns"} in a ${w}px column`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: w + 200, height: 900 });
    await openApp(page, `?host=flex&w=${w}&project=1`);
    await expect(page.getByText("1 of 4 tasks done")).toBeVisible();
    const [about, progress] = await leftEdges(page);
    if (stacked) expect(progress).toBeCloseTo(about!, 0);
    else expect(progress).toBeGreaterThan(about! + 300);
  });
}

// A 1280px laptop with SharePoint's site navigation leaves the app about 894px: the board's
// four lanes still fit side by side, with no sideways scroll.
test("the task board's four lanes fit a 894px column", async ({ page }) => {
  await page.setViewportSize({ width: 1094, height: 900 });
  await openApp(page, "?host=page&w=894&project=1&tab=tasks");
  const board = page.locator('[data-feature="tasks.board"]');
  await expect(board.getByRole("heading", { name: /^Done/ })).toBeVisible();
  const overflow = await board.evaluate((b) => b.scrollWidth - b.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("the risk register fits a 894px column, scrolling its table rather than the page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1094, height: 900 });
  await openApp(page, "?host=page&w=894&view=risks");
  await expect(
    page.locator('[data-feature="risks.register"]').getByText("Vendor delays"),
  ).toBeVisible();
  const w = await widths(page);
  expect(w.app).toBeCloseTo(w.column, 0);
  expect(w.overflow).toBeLessThanOrEqual(0);
});

// The portfolio's default view must not scroll sideways on a laptop: Budget, the last default
// column, would sit past the edge. Both skins, since their header buttons differ in width.
for (const skin of ["fluent", "shadcn"] as const) {
  test(`the portfolio's default view fits a 894px column (${skin})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1094, height: 900 });
    await openApp(
      page,
      `?host=page&w=894${skin === "shadcn" ? "&showcase=1&skin=shadcn" : ""}`,
    );
    const table = page.locator('[data-feature="portfolio.table"]');
    await expect(table.getByText("Vendor audit")).toBeVisible();
    // How far the table scrolls sideways: its scroller's overflow. A cell whose text is cut
    // off with an ellipsis overflows too, but it doesn't scroll, so it doesn't count.
    const inner = await table.evaluate((root) =>
      Math.max(
        0,
        ...[root, ...root.querySelectorAll("*")]
          .filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowX))
          .map((e) => e.scrollWidth - e.clientWidth),
      ),
    );
    expect(inner).toBeLessThanOrEqual(0);
    const w = await widths(page);
    expect(w.overflow).toBeLessThanOrEqual(0);
  });
}

test("the Status tab fits a 894px column, with its past months", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1094, height: 900 });
  await openApp(page, "?host=page&w=894&project=1&tab=status");
  await expect(
    page.locator('[data-feature="status.history"]').getByRole("row"),
  ).toHaveCount(2);
  const w = await widths(page);
  expect(w.app).toBeCloseTo(w.column, 0);
  expect(w.overflow).toBeLessThanOrEqual(0);
});

test("Reports fits a 894px column", async ({ page }) => {
  await page.setViewportSize({ width: 1094, height: 900 });
  await openApp(page, "?host=page&w=894&view=reports");
  await expect(page.locator('[data-feature="reports.progress"]')).toBeVisible();
  const w = await widths(page);
  expect(w.app).toBeCloseTo(w.column, 0);
  expect(w.overflow).toBeLessThanOrEqual(0);
});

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

test("inside the shadcn skin, default borders, outlines and the background use its tokens", async ({
  page,
}) => {
  await openApp(page, "?showcase=1&skin=shadcn");
  await expect(page.locator(".pt-app.speel-shadcn")).toBeAttached();
  const seen = await page.evaluate(() => {
    const skin = document.querySelector<HTMLElement>(".pt-app.speel-shadcn")!;
    // A bordered box with no colour of its own takes the skin's default border colour.
    const box = document.createElement("div");
    box.style.borderStyle = "solid";
    box.style.borderWidth = "1px";
    // Each token, resolved to a colour the same way.
    const token = (name: string) => {
      const probe = document.createElement("div");
      probe.style.color = `var(${name})`;
      skin.appendChild(probe);
      const c = getComputedStyle(probe).color;
      probe.remove();
      return c;
    };
    skin.appendChild(box);
    const out = {
      border: getComputedStyle(box).borderTopColor,
      borderToken: token("--border"),
      foreground: getComputedStyle(skin).color,
      foregroundToken: token("--foreground"),
      background: getComputedStyle(skin).backgroundColor,
      backgroundToken: token("--background"),
    };
    box.remove();
    return out;
  });
  expect(seen.border).toBe(seen.borderToken);
  expect(seen.foreground).toBe(seen.foregroundToken);
  expect(seen.background).toBe(seen.backgroundToken);
});
