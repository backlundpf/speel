import { test, expect, type Page } from "@playwright/test";
import { historyAdded, openApp, trackHistory } from "./harness";

const table = (page: Page) => page.locator('[data-feature="risks.register"]');
const rowOf = (page: Page, text: string) =>
  table(page).getByRole("row").filter({ hasText: text });
/** The risk IDs the register shows, top to bottom. */
const ids = async (page: Page): Promise<string[]> =>
  (await table(page).getByRole("row").allInnerTexts())
    .map((t) => /R-\d+/.exec(t)?.[0])
    .filter((t): t is string => !!t);

test("lists open risks on open projects, across projects, highest rated first", async ({
  page,
}) => {
  await openApp(page, "?view=risks");
  await expect(rowOf(page, "Vendor delays")).toHaveCount(1);
  expect(await ids(page)).toEqual(["R-01", "R-04", "R-02"]);
  // Closed (R-03) and on a Complete project (R-05): not in the register.
  await expect(rowOf(page, "Budget overrun")).toHaveCount(0);
  await expect(rowOf(page, "Archive format obsolete")).toHaveCount(0);
});

test("shows each risk's project, rating, owner, mitigations and next due date", async ({
  page,
}) => {
  await openApp(page, "?view=risks");
  const row = rowOf(page, "Vendor delays");
  await expect(row).toContainText("Intranet refresh");
  await expect(row.locator(".pt-rating")).toContainText("High");
  await expect(row).toContainText("Avery Park");
  await expect(row.locator('.pt-health[data-health="late"]')).toContainText(
    "1 overdue",
  );
  await expect(rowOf(page, "Missing contracts")).toContainText("—");
});

test("a project link opens that project's Risks tab, and Back returns", async ({
  page,
}) => {
  await trackHistory(page);
  await openApp(page, "?view=risks");
  const link = rowOf(page, "Vendor delays").getByRole("link", {
    name: "Intranet refresh",
  });
  await expect(link).toHaveAttribute("href", /project=1&tab=risks$/);
  await link.click();
  await expect(
    page.getByRole("heading", { name: "Intranet refresh" }),
  ).toBeVisible();
  await expect(
    page.getByRole("tab", { name: "Risks", selected: true }),
  ).toBeVisible();
  expect(await historyAdded(page)).toBe(1);
  await page.goBack();
  await expect(rowOf(page, "Missing contracts")).toHaveCount(1);
});

test("grouping by project says so in the URL and survives a visit to a project", async ({
  page,
}) => {
  await openApp(page, "?view=risks");
  await page.getByRole("button", { name: "Group: None" }).click();
  await page.getByRole("menuitemcheckbox", { name: "Project" }).click();
  await expect(page).toHaveURL(/rg=project/);
  const header = (name: string) =>
    table(page)
      .getByRole("row")
      .filter({ hasText: new RegExp(`${name}.*\\(\\d+\\)|${name}\\s*\\d+$`) });
  await expect(header("Intranet refresh")).toHaveCount(1);
  await expect(header("Vendor audit")).toHaveCount(1);
  await rowOf(page, "Missing contracts")
    .getByRole("link", { name: "Vendor audit" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Vendor audit" }),
  ).toBeVisible();
  await page.goBack();
  await expect(header("Vendor audit")).toHaveCount(1);
});

test("a risk opens its panel from the register", async ({ page }) => {
  await openApp(page, "?view=risks");
  await table(page).getByRole("button", { name: "Missing contracts" }).click();
  await expect(page.locator(".ms-Panel-main")).toContainText(
    "R-04 · Missing contracts",
  );
});

test("the register exports to Excel and prints", async ({ page }) => {
  await openApp(page, "?view=risks");
  await expect(rowOf(page, "Vendor delays")).toHaveCount(1);
  await expect(
    table(page).getByRole("button", { name: "Export Excel" }),
  ).toBeVisible();
  await expect(
    table(page).getByRole("button", { name: "Print" }),
  ).toBeVisible();
});

test("a project in a register link is dropped without a Back step", async ({
  page,
}) => {
  await trackHistory(page);
  await openApp(page, "?view=risks&project=3");
  await expect(rowOf(page, "Vendor delays")).toHaveCount(1);
  await expect(page).not.toHaveURL(/project=/);
  await expect(page).toHaveURL(/view=risks/);
  expect(await historyAdded(page)).toBe(0);
});

test("a risk with no open/closed value counts as open, as it does on its project", async ({
  page,
}) => {
  await openApp(page, "");
  await expect(page.getByRole("button", { name: "New project" })).toBeVisible();
  await page.evaluate(() =>
    (
      window as unknown as {
        __provider: { seedRow: (list: object, row: object) => number };
      }
    ).__provider.seedRow(
      { kind: "title", value: "Risks" },
      {
        Title: "Status unset",
        Likelihood: "Low",
        Impact: "Low",
        IsOpen: null,
        ProjectId: 1,
      },
    ),
  );
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("button", { name: "Risks" })
    .click();
  await expect(rowOf(page, "Status unset")).toHaveCount(1);
});

test("the main navigation and a register link leave a project's section settings behind", async ({
  page,
}) => {
  await openApp(page, "?project=2&tab=risks&risks=all");
  await expect(
    page.locator('[data-feature="risks.table"]').getByText("Missing contracts"),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("button", { name: "Risks" })
    .click();
  await expect(rowOf(page, "Vendor delays")).toHaveCount(1);
  await expect(page).not.toHaveURL(/risks=all/);
  await rowOf(page, "Vendor delays")
    .getByRole("link", { name: "Intranet refresh" })
    .click();
  await expect(page).not.toHaveURL(/risks=all/);
  await expect(
    page.getByRole("group", { name: "Show" }).locator(".pt-toggle[data-on]"),
  ).toHaveText("Open");
});
