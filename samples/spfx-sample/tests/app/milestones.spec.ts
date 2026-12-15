import { test, expect, type Locator, type Page } from "@playwright/test";
import { openApp } from "./harness";

const table = (page: Page) => page.locator('[data-feature="milestones.table"]');
/** Opens a Fluent date picker by its label and clicks a mid-month day (always in view):
 *  15, or 16 when 15 is today — today's cell is drawn apart and never settles for a click. */
const pickMidMonthDay = async (page: Page, scope: Locator, label: string) => {
  const day = new Date().getDate() === 15 ? "16" : "15";
  await scope.getByRole("combobox", { name: label }).click();
  await page
    .locator('button[class*="dayButton"]')
    .filter({ hasText: new RegExp(`^${day}$`) })
    .first()
    .click();
};
const rowOf = (page: Page, title: string) =>
  table(page).getByRole("row").filter({ hasText: title });

test("lists the project's milestones, earliest planned first", async ({
  page,
}) => {
  await openApp(page, "?project=1&tab=milestones");
  await expect(rowOf(page, "Design sign-off")).toHaveCount(1);
  await expect(rowOf(page, "Go live")).toHaveCount(1);
  const titles = await table(page)
    .getByRole("row")
    .filter({ hasText: /Design sign-off|Go live/ })
    .allInnerTexts();
  expect(titles[0]).toContain("Design sign-off");
});

test("status reads as a pill, and a complete milestone shows no health", async ({
  page,
}) => {
  await openApp(page, "?project=1&tab=milestones");
  await expect(rowOf(page, "Design sign-off").locator(".pt-pill")).toHaveText(
    "Complete",
  );
  await expect(
    rowOf(page, "Design sign-off").locator(".pt-health"),
  ).toHaveCount(0);
  await expect(rowOf(page, "Go live").locator(".pt-health")).toContainText(
    "On track",
  );
});

test("a completed milestone needs its actual date", async ({ page }) => {
  await openApp(page, "?project=1&tab=milestones");
  await page.getByRole("button", { name: "New milestone" }).click();
  const form = page.getByRole("dialog", { name: "New milestone" });
  await form.getByRole("textbox", { name: "Milestone" }).fill("Pilot");
  await form.getByRole("combobox", { name: "Status" }).click();
  await page.getByRole("option", { name: "Complete" }).click();
  await pickMidMonthDay(page, form, "Planned date");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form).toBeAttached();
  await expect(page.getByText("Milestone created")).toHaveCount(0);

  await pickMidMonthDay(page, form, "Actual date");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Milestone created")).toBeVisible();
  await expect(rowOf(page, "Pilot")).toHaveCount(1);
});

test("deleting a milestone asks first", async ({ page }) => {
  await openApp(page, "?project=1&tab=milestones");
  await rowOf(page, "Go live").getByRole("button", { name: "Delete" }).click();
  await page
    .getByRole("dialog", { name: "Delete milestone?" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(page.getByText("Milestone deleted")).toBeVisible();
  await expect(rowOf(page, "Go live")).toHaveCount(0);
});
