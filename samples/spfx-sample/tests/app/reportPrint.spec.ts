import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./harness";
import { addMonths, monthKey, monthName } from "../../src/app/status/months";

// The fixture: statuses for M-2, M-1 and M, and a Finalised report for M-3 (by Avery Park).
const L = "en-US";
const today = new Date();
const M = monthKey(today);
const M3 = addMonths(M, -3);
const name = (key: string) => monthName(key, today, L);

const header = (page: Page) => page.locator('[data-feature="reports.month"]');
const printButton = (page: Page) =>
  header(page).getByRole("button", { name: "Print", exact: true });

/** Clicks Print and returns the window it opens, with its pack rendered. */
async function openPrint(page: Page): Promise<Page> {
  await expect(printButton(page)).toBeEnabled();
  const [popup] = await Promise.all([
    page.waitForEvent("popup"),
    printButton(page).click(),
  ]);
  await expect(popup.locator("h1")).toBeVisible();
  return popup;
}

test.describe("Print: the window", () => {
  test("a finalised month opens in its own window, titled for its file", async ({
    page,
  }) => {
    await openApp(page, `?view=reports&month=${M3}`);
    const popup = await openPrint(page);
    await expect(popup).toHaveTitle(`Report ${M3}`);
    await expect(popup.locator("h1")).toHaveText(
      `Monthly report — ${name(M3)}`,
    );
    await expect(popup.getByRole("toolbar", { name: "Print" })).toContainText(
      `${name(M3)} · Finalised`,
    );
  });

  test("Print / Save as PDF prints the window, and the toolbar does not print", async ({
    page,
  }) => {
    await openApp(page, `?view=reports&month=${M3}`);
    const popup = await openPrint(page);
    await popup.evaluate(() => {
      window.print = () => {
        (window as unknown as { __printed: boolean }).__printed = true;
      };
    });
    await popup.getByRole("button", { name: "Print / Save as PDF" }).click();
    expect(
      await popup.evaluate(
        () => (window as unknown as { __printed?: boolean }).__printed,
      ),
    ).toBe(true);
    await popup.emulateMedia({ media: "print" });
    await expect(popup.getByRole("toolbar", { name: "Print" })).toBeHidden();
  });

  test("the window carries no app, Fluent or shadcn chrome: one stylesheet of its own", async ({
    page,
  }) => {
    for (const skin of ["", "&showcase=1&skin=shadcn"]) {
      await openApp(page, `?view=reports&month=${M3}${skin}`);
      const popup = await openPrint(page);
      await expect(
        popup.locator(
          '[class*="ms-"], [class*="pt-"], [data-feature], [data-showcase], link[rel="stylesheet"], i[data-icon-name], svg',
        ),
      ).toHaveCount(0);
      await expect(popup.locator("style")).toHaveCount(1);
      expect(await popup.evaluate(() => document.compatMode)).toBe(
        "CSS1Compat",
      );
      await popup.close();
    }
  });

  test("a blocked window says so, and the page carries on", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.open = () => null;
    });
    await openApp(page, `?view=reports&month=${M3}`);
    await printButton(page).click();
    await expect(
      page.getByText("The browser blocked the print window"),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Reports" })).toBeVisible();
  });

  test("Print again while the window is open brings it back, without a second one", async ({
    page,
  }) => {
    await openApp(page, `?view=reports&month=${M3}`);
    const popup = await openPrint(page);
    let more = 0;
    page.context().on("page", () => more++);
    await printButton(page).click();
    await expect(popup.locator("h1")).toBeVisible();
    expect(more).toBe(0);
  });

  test("closed, then Print again: a fresh window with the whole pack", async ({
    page,
  }) => {
    await openApp(page, `?view=reports&month=${M3}`);
    const first = await openPrint(page);
    await first.close();
    const second = await openPrint(page);
    await expect(second.locator("h1")).toHaveText(
      `Monthly report — ${name(M3)}`,
    );
  });

  test("leaving Reports closes the window", async ({ page }) => {
    await openApp(page, `?view=reports&month=${M3}`);
    const popup = await openPrint(page);
    await page
      .getByRole("navigation", { name: "Main" })
      .getByRole("button", { name: "Projects" })
      .click();
    await expect.poll(() => popup.isClosed()).toBe(true);
  });

  test("choosing another month closes the window: it printed the month it was opened on", async ({
    page,
  }) => {
    await openApp(page, `?view=reports&month=${M3}`);
    const popup = await openPrint(page);
    await header(page).getByRole("combobox", { name: "Month" }).click();
    await page.getByRole("option", { name: name(M), exact: true }).click();
    await expect.poll(() => popup.isClosed()).toBe(true);
  });

  test("Print is the primary action on a finalised month, and secondary beside Finalise", async ({
    page,
  }) => {
    await openApp(page, `?view=reports&month=${M3}`);
    await expect(
      header(page).locator('[data-feature="report.print"]').getByRole("button"),
    ).toContainText("Print");
    // The Fluent skin's primary button.
    const primary = (p: Page) =>
      printButton(p).evaluate((b) =>
        b.classList.contains("ms-Button--primary"),
      );
    expect(await primary(page)).toBe(true);
    await openApp(page, `?view=reports&month=${M}`);
    expect(await primary(page)).toBe(false);
  });
});
