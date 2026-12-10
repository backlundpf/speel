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

const SECTIONS = [
  "Executive summary",
  "Project summaries",
  "Project detail",
  "Risk register",
  "Mitigation strategies",
  "Significant milestones",
  "Upcoming tasks",
];
const section = (page: Page, title: string) =>
  page
    .locator('[data-feature="reports.sections"]')
    .getByRole("region", { name: title });
const tile = (page: Page, label: string) =>
  section(page, "Executive summary").locator(".pt-tile", { hasText: label });
const bodyRows = (page: Page, title: string) =>
  section(page, title).locator('[role="row"]:has([role="gridcell"])');
/** The first cell of each body row in a section's table, read once. */
const firstCells = (page: Page, title: string) =>
  bodyRows(page, title).evaluateAll((rows) =>
    rows.map((r) => r.querySelector('[role="gridcell"]')?.textContent ?? ""),
  );
const rowOf = (page: Page, title: string, text: string) =>
  bodyRows(page, title).filter({ hasText: text });

test.describe("Reports: the pack", () => {
  test("a month in progress previews all seven sections, live", async ({
    page,
  }) => {
    await openApp(page, "?view=reports");
    await expect(
      page.locator('[data-feature="reports.sections"] section h3'),
    ).toHaveText(SECTIONS);
    // Highest rated first; R-05 is on a Complete project. R-03 closed two days ago, so it
    // shows (as Closed) only while that is still this month.
    const closedThisMonth =
      monthKey(new Date(Date.now() - 2 * 86_400_000)) === M;
    await expect
      .poll(() => firstCells(page, "Risk register"))
      .toEqual(
        closedThisMonth
          ? ["R-01", "R-04", "R-03", "R-02"]
          : ["R-01", "R-04", "R-02"],
      );
    // Trend against the finalised M-3: R-01 was rated 6, R-02 the same 2, R-04 is new.
    await expect(rowOf(page, "Risk register", "R-01")).toContainText("↑ Up");
    await expect(rowOf(page, "Risk register", "R-02")).toContainText("→ Same");
    await expect(rowOf(page, "Risk register", "R-04")).toContainText("New");
  });

  test("a risk closed in a month shows in that month as Closed", async ({
    page,
  }) => {
    const closedIn = monthKey(new Date(Date.now() - 2 * 86_400_000));
    await openApp(page, `?view=reports&month=${closedIn}`);
    await expect(rowOf(page, "Risk register", "R-03")).toContainText("Closed");
  });

  test("mitigations, with what is overdue", async ({ page }) => {
    await openApp(page, "?view=reports");
    await expect(
      rowOf(page, "Mitigation strategies", "Weekly vendor check-in"),
    ).toContainText("Overdue");
    await expect(section(page, "Mitigation strategies")).toContainText(
      "Raise at the steering meeting",
    );
  });

  test("the summary and the project rows read the month's statuses", async ({
    page,
  }) => {
    await openApp(page, "?view=reports");
    await expect(tile(page, "Active projects")).toContainText("2");
    await expect(tile(page, "No status")).toContainText("2");
    await expect(tile(page, "Open high risks")).toContainText("1");
    // Vendor audit's M status is a draft: not a submission.
    await expect(
      rowOf(page, "Project summaries", "Vendor audit"),
    ).toContainText("No status submitted");
  });

  test("a finalised month renders what was stored", async ({ page }) => {
    await openApp(page, `?view=reports&month=${M3}`);
    const projects = section(page, "Project summaries");
    // Project 99 no longer exists; the frozen month still names it.
    await expect(projects).toContainText("Old intranet");
    await expect(projects).not.toContainText("Intranet refresh");
    await expect(rowOf(page, "Risk register", "R-09")).toContainText(
      "Old risk",
    );
    await expect(tile(page, "Active projects")).toContainText("1");
  });

  test("each table section exports to Excel", async ({ page }) => {
    await openApp(page, "?view=reports");
    for (const title of [
      "Project summaries",
      "Risk register",
      "Mitigation strategies",
      "Significant milestones",
      "Upcoming tasks",
    ])
      await expect(
        section(page, title).getByRole("button", {
          name: `Export ${title} to Excel`,
        }),
      ).toBeVisible();
    const download = page.waitForEvent("download");
    await section(page, "Risk register")
      .getByRole("button", { name: "Export Risk register to Excel" })
      .click();
    expect((await download).suggestedFilename()).toMatch(
      new RegExp(`^report-${M}-risks`),
    );
  });
});

test("the Finalise confirm lists the missing projects as a bulleted list, in either skin", async ({
  page,
}) => {
  for (const skin of ["", "&showcase=1&skin=shadcn"]) {
    await openApp(page, `?view=reports&month=${M1}${skin}`);
    const finalise = header(page).getByRole("button", {
      name: "Finalise",
      exact: true,
    });
    await expect(finalise).toBeEnabled();
    await finalise.click();
    const item = page.getByRole("dialog").getByRole("listitem").first();
    await expect(item).toBeVisible();
    expect(
      await item.evaluate(
        (li) => getComputedStyle(li.parentElement!).listStyleType,
      ),
    ).toBe("disc");
  }
});

test("a section's export sits beside its title, and the table right under it, in either skin", async ({
  page,
}) => {
  for (const skin of ["", "&showcase=1&skin=shadcn"]) {
    await openApp(page, `?view=reports${skin}`);
    for (const title of ["Project summaries", "Risk register"]) {
      const s = section(page, title);
      const heading = s.getByRole("heading", { name: title });
      const exportButton = s.getByRole("button", {
        name: `Export ${title} to Excel`,
      });
      // Fluent's header cells are columnheaders; the shadcn table's are <th>.
      const header = s.locator('[role="columnheader"], th').first();
      await expect(header).toBeVisible();
      const [h, b, c] = await Promise.all([
        heading.boundingBox(),
        exportButton.boundingBox(),
        header.boundingBox(),
      ]);
      // One row: the export's middle is level with the title's.
      expect(
        Math.abs(b!.y + b!.height / 2 - (h!.y + h!.height / 2)),
      ).toBeLessThan(4);
      expect(b!.x).toBeGreaterThan(h!.x + h!.width);
      // No band between them: the column headers start close under the title.
      expect(c!.y - (h!.y + h!.height)).toBeLessThan(40);
    }
  }
});
