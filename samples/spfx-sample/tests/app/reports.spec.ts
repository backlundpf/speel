import { test, expect, type Page } from "@playwright/test";
import { historyAdded, openApp, trackHistory } from "./harness";
import { addMonths, monthKey, monthName } from "../../src/app/status/months";

// The fixture seeds relative to the current month M: statuses for M-2, M-1 and M, and a
// Finalised report for M-3.
const L = "en-US";
const today = new Date();
const M = monthKey(today);
const M1 = addMonths(M, -1);
const M3 = addMonths(M, -3);
const M4 = addMonths(M, -4);
const name = (key: string) => monthName(key, today, L);

const header = (page: Page) => page.locator('[data-feature="reports.month"]');
const progress = (page: Page) =>
  page.locator('[data-feature="reports.progress"]');
const monthPicker = (page: Page) =>
  header(page).getByRole("combobox", { name: "Month" });
const pill = (page: Page) => header(page).locator(".pt-pill");

async function pickMonth(page: Page, key: string): Promise<void> {
  await monthPicker(page).click();
  await page.getByRole("option", { name: name(key), exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`month=${key}`));
}

const progressRows = (page: Page) => progress(page).locator(".pt-list-row");

test.describe("Reports: months", () => {
  test("opens on the newest open month, with no Back step", async ({
    page,
  }) => {
    await trackHistory(page);
    await openApp(page, "?view=reports");
    await expect(page).toHaveURL(new RegExp(`month=${M}`));
    expect(await historyAdded(page)).toBe(0);
    await expect(page.getByRole("heading", { name: "Reports" })).toBeVisible();
    await expect(monthPicker(page)).toContainText(name(M));
    await expect(pill(page)).toHaveText("Open");

    await monthPicker(page).click();
    const options = await page.getByRole("option").allTextContents();
    expect(options).toEqual(
      [0, -1, -2, -3, -4, -5, -6].map((n) => name(addMonths(M, n))),
    );
  });

  test("choosing a month replaces it and shows who has submitted", async ({
    page,
  }) => {
    await trackHistory(page);
    await openApp(page, "?view=reports");
    await pickMonth(page, M1);
    expect(await historyAdded(page)).toBe(0);
    await expect(progress(page)).toContainText("1 of 2 submitted");
    await expect(progressRows(page)).toHaveCount(2);
    await expect(progressRows(page).nth(0)).toContainText("Intranet refresh");
    await expect(progressRows(page).nth(0)).toContainText("Submitted");
    await expect(progressRows(page).nth(1)).toContainText("Vendor audit");
    await expect(progressRows(page).nth(1)).toContainText("None");
    await expect(progress(page)).not.toContainText("Legacy archive");
  });

  test("this month: a draft is not a submission", async ({ page }) => {
    await openApp(page, "?view=reports");
    await expect(progress(page)).toContainText("0 of 2 submitted");
    await expect(progressRows(page).nth(1)).toContainText("Draft");
  });

  test("a project link opens its Status tab, and Back returns to the month", async ({
    page,
  }) => {
    await trackHistory(page);
    await openApp(page, `?view=reports&month=${M1}`);
    const link = progress(page).getByRole("link", { name: "Intranet refresh" });
    await expect(link).toHaveAttribute("href", /project=1&tab=status/);
    await link.click();
    await expect(page).toHaveURL(/\?project=1&tab=status$/);
    expect(await historyAdded(page)).toBe(1);
    await expect(
      page.locator('[data-feature="status.month"]').first(),
    ).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`view=reports&month=${M1}`));
    await expect(monthPicker(page)).toContainText(name(M1));
  });

  test("a finalised month says who finalised it, with no Submissions", async ({
    page,
  }) => {
    await openApp(page, `?view=reports&month=${M3}`);
    await expect(pill(page)).toHaveText("Finalised");
    await expect(header(page)).toContainText("Finalised by Avery Park");
    await expect(progress(page)).toHaveCount(0);
  });

  test("an older month with no report is not finalised", async ({ page }) => {
    await openApp(page, `?view=reports&month=${M4}`);
    await expect(pill(page)).toHaveText("Not finalised");
  });

  test("a month that is not offered is corrected, with no Back step", async ({
    page,
  }) => {
    await trackHistory(page);
    await openApp(page, "?view=reports&month=bogus");
    await expect(page).toHaveURL(new RegExp(`month=${M}`));
    expect(await historyAdded(page)).toBe(0);
  });

  test("leaving Reports leaves its month behind", async ({ page }) => {
    await openApp(page, `?view=reports&month=${M1}`);
    await page
      .getByRole("navigation", { name: "Main" })
      .getByRole("button", { name: "Projects" })
      .click();
    await expect(page).not.toHaveURL(/month=/);
  });
});
