import { test, expect, type Locator, type Page } from "@playwright/test";
import { historyAdded, openApp, trackHistory } from "./harness";

const table = (page: Page) => page.locator('[data-feature="risks.table"]');
const rowOf = (page: Page, text: string) =>
  table(page).getByRole("row").filter({ hasText: text });
/** The risk IDs the table shows, top to bottom. */
const ids = async (page: Page): Promise<string[]> =>
  (await table(page).getByRole("row").allInnerTexts())
    .map((t) => /R-\d+/.exec(t)?.[0])
    .filter((t): t is string => !!t);

type Switch =
  "failDeletes" | "failUpdates" | "failInserts" | "failDeletesIn" | "readsFail";
const flip = (page: Page, key: Switch, value: unknown = true) =>
  page.evaluate(
    ([k, v]) => {
      (window as unknown as { __provider: Record<string, unknown> }).__provider[
        k as string
      ] = v;
    },
    [key, value] as const,
  );
const pending = (page: Page) =>
  page.evaluate(() =>
    (
      window as unknown as {
        __ctx: { changeTracker: { hasChanges(): boolean } };
      }
    ).__ctx.changeTracker.hasChanges(),
  );
/** Mitigations still stored for a risk. */
const mitigationsOf = (page: Page, riskId: number) =>
  page.evaluate(async (id) => {
    const ctx = (
      window as unknown as {
        __ctx: {
          mitigations: {
            toArrayAsync(): Promise<{ RiskId: number | null }[]>;
          };
        };
      }
    ).__ctx;
    const rows = await ctx.mitigations.toArrayAsync();
    return rows.filter((m) => m.RiskId === id).length;
  }, riskId);
/** Picks a radio choice inside a form field group. */
const choose = async (scope: Locator, field: string, option: string) =>
  scope
    .getByRole("radiogroup", { name: field })
    .getByText(option, { exact: true })
    .click();

test.describe("workspace Risks tab", () => {
  test("sits between Milestones and Files", async ({ page }) => {
    await openApp(page, "?project=1&tab=risks");
    const tabs = page
      .getByRole("tablist", { name: "Project sections" })
      .getByRole("tab");
    await expect(tabs).toHaveText([
      "Overview",
      "Tasks",
      "Milestones",
      "Risks",
      "Files",
    ]);
    await expect(
      page.getByRole("tab", { name: "Risks", selected: true }),
    ).toBeVisible();
  });

  test("lists the open risks, highest rated first", async ({ page }) => {
    await openApp(page, "?project=1&tab=risks");
    await expect(rowOf(page, "Vendor delays")).toHaveCount(1);
    expect(await ids(page)).toEqual(["R-01", "R-02"]);
    const rating = rowOf(page, "Vendor delays").locator(".pt-rating");
    await expect(rating).toContainText("High");
    await expect(rating.locator("[data-icon-name]")).toHaveCount(1);
  });

  test("All shows closed risks too, without a Back step", async ({ page }) => {
    await trackHistory(page);
    await openApp(page, "?project=1&tab=risks");
    await expect(rowOf(page, "Vendor delays")).toHaveCount(1);
    await table(page).getByRole("button", { name: "All" }).click();
    await expect(page).toHaveURL(/risks=all/);
    await expect(rowOf(page, "Budget overrun")).toHaveCount(1);
    expect(await ids(page)).toEqual(["R-01", "R-03", "R-02"]);
    await expect(rowOf(page, "Budget overrun")).toContainText("Closed");
    expect(await historyAdded(page)).toBe(0);
  });

  test("a risk's mitigations are counted, overdue ones flagged", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=risks");
    const row = rowOf(page, "Vendor delays");
    await expect(row).toContainText("2");
    await expect(row.locator('.pt-health[data-health="late"]')).toContainText(
      "1 overdue",
    );
    await expect(
      rowOf(page, "Content not ready").locator(".pt-health"),
    ).toHaveCount(0);
  });

  test("New risk adds a rated risk with the next ID", async ({ page }) => {
    await openApp(page, "?project=1&tab=risks");
    await page.getByRole("button", { name: "New risk" }).click();
    const form = page.getByRole("dialog", { name: "New risk" });
    await form.getByRole("textbox", { name: "Title" }).fill("Launch slips");
    await choose(form, "Likelihood", "High");
    await choose(form, "Impact", "Medium");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Risk created")).toBeVisible();
    const row = rowOf(page, "Launch slips");
    await expect(row).toContainText("R-06");
    await expect(row.locator(".pt-rating")).toContainText("High");
  });

  test("editing a risk saves it", async ({ page }) => {
    await openApp(page, "?project=1&tab=risks");
    await rowOf(page, "Content not ready")
      .getByRole("button", { name: "Edit" })
      .click();
    const form = page.locator(".ms-Panel-main");
    await form.getByRole("textbox", { name: "Title" }).fill("Content late");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Risk saved")).toBeVisible();
    await expect(rowOf(page, "Content late")).toHaveCount(1);
  });

  test("deleting a risk asks, and takes its mitigations", async ({ page }) => {
    await openApp(page, "?project=1&tab=risks");
    await rowOf(page, "Vendor delays")
      .getByRole("button", { name: "Delete" })
      .click();
    const ask = page.getByRole("dialog", { name: "Delete risk?" });
    await expect(ask).toContainText("R-01");
    await ask.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByText("Risk deleted")).toBeVisible();
    await expect(rowOf(page, "Vendor delays")).toHaveCount(0);
    expect(await mitigationsOf(page, 1)).toBe(0);
  });

  test("a risk whose mitigation cannot be deleted is kept", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=risks");
    await flip(page, "failDeletesIn", "Mitigations");
    await rowOf(page, "Vendor delays")
      .getByRole("button", { name: "Delete" })
      .click();
    await page
      .getByRole("dialog", { name: "Delete risk?" })
      .getByRole("button", { name: "Delete", exact: true })
      .click();
    await expect(page.getByText("Delete failed")).toBeVisible();
    await expect(rowOf(page, "Vendor delays")).toHaveCount(1);
    expect(await pending(page)).toBe(false);
  });
});
