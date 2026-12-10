import { test, expect } from "./fixtures/auth.fixtures";
import type { Locator, Page } from "@playwright/test";
import { ProjectDashboardPage } from "./pages/projectDashboard.page";
import { monthKey, monthName, monthShort } from "../src/app/status/months";

// A missing control fails the step in 30s rather than hanging until the test times out.
test.use({ viewport: { width: 1600, height: 1000 }, actionTimeout: 30_000 });

/**
 * Live coverage of a monthly status on a real SharePoint site: started on a project that has
 * none for this month (carrying last month's text), blocked from submitting without a RAG,
 * submitted (the header's health follows), put back to draft (health returns), and seen on
 * the portfolio. Self-cleaning: the status it starts is deleted in the `finally`, through the
 * admin page's context. Needs the AddStatuses migration and the seed (`window.pd.migrations.up()`,
 * `window.pd.seed()` on the admin page).
 */

// The seed's projects: each has last month's status (whose text Start carries over) and tasks.
const SEEDED = new Set([
  "Customer Portal",
  "Mobile Checkout",
  "Data Warehouse Migration",
  "Design System Refresh",
  "API Gateway",
]);

const L = "en-US";
const today = new Date();
const M = monthKey(today);
const monthStatus = `${monthShort(M, today, L)} status`;

const portfolio = (page: Page) =>
  page.locator('[data-feature="portfolio.table"]');
const header = (page: Page) =>
  page.locator('[data-feature="workspace.header"]');

/** Each row's cell under the month-status column, by its header's place. */
async function monthCellIndex(page: Page): Promise<number> {
  await expect(
    portfolio(page).getByRole("columnheader", { name: monthStatus }),
  ).toBeVisible({ timeout: 30_000 });
  const headers = (
    await portfolio(page).getByRole("columnheader").allInnerTexts()
  ).map((h) => h.replace(/[^\p{L}\p{N} ]/gu, "").trim());
  const at = headers.indexOf(monthStatus);
  expect(at).toBeGreaterThanOrEqual(0);
  return at;
}
const monthCell = (row: Locator, at: number) =>
  row.getByRole("gridcell").nth(at);

/** Deletes project `projectId`'s status for this month, through the admin page. */
async function deleteStatus(page: Page, projectId: number): Promise<void> {
  const dash = new ProjectDashboardPage(page);
  await dash.open("admin");
  await page.evaluate(
    async ([id, month]) => {
      type Row = { ProjectId: number | null; Month: string | null };
      const ctx = (
        window as unknown as {
          pd: {
            ctx: {
              statuses: {
                toArrayAsync(): Promise<Row[]>;
                remove(r: Row): void;
              };
              saveChangesAsync(): Promise<unknown>;
            };
          };
        }
      ).pd.ctx;
      for (const r of await ctx.statuses.toArrayAsync())
        if (r.ProjectId === id && r.Month === month) ctx.statuses.remove(r);
      await ctx.saveChangesAsync();
    },
    [projectId, M] as const,
  );
}

test("a monthly status is started, blocked, submitted and put back to draft", async ({
  authPage: page,
}) => {
  test.setTimeout(300_000);
  const dash = new ProjectDashboardPage(page);
  await dash.open();
  let projectId: number | undefined;

  try {
    // 1. A seeded project that owes this month's status.
    await expect(portfolio(page).getByRole("row").nth(1)).toBeVisible({
      timeout: 30_000,
    });
    const at = await monthCellIndex(page);
    const rows = portfolio(page).getByRole("row");
    let title: string | undefined;
    for (let i = 1; i < (await rows.count()) && !title; i++) {
      const row = rows.nth(i);
      const link = row.getByRole("link").first();
      if ((await link.count()) === 0) continue;
      const t = (await link.innerText()).trim();
      if (
        SEEDED.has(t) &&
        (await monthCell(row, at).innerText()).trim() === "None"
      )
        title = t;
    }
    expect(title, "a seeded project with no status this month").toBeDefined();
    await dash.titleLink(title!).click();
    await expect(dash.workspaceHeading(title!)).toBeVisible({
      timeout: 30_000,
    });
    projectId = Number(new URL(page.url()).searchParams.get("project"));
    expect(projectId).toBeGreaterThan(0);
    // What the header says before: the latest submitted month's RAG, or the schedule.
    const healthBefore = (
      await header(page).locator(".pt-rag, .pt-health").first().innerText()
    ).trim();

    // 2. Start it: last month's issues carry over; % complete is suggested.
    await dash.workspaceSections().getByRole("tab", { name: "Status" }).click();
    const card = page.getByRole("group", {
      name: `${monthName(M, today, L)} status`,
    });
    await card
      .getByRole("button", { name: `Start ${monthName(M, today, L)} status` })
      .click();
    await expect(dash.toast("Status started")).toBeVisible({ timeout: 30_000 });
    await expect(
      card.getByRole("textbox", { name: "Issues / blockers" }),
    ).toHaveValue("Waiting on vendor sign-off");
    await expect(
      card.getByRole("spinbutton", { name: "% complete" }),
    ).toHaveValue(/^\d+$/);

    // 3. Submitting needs a RAG.
    await card.getByRole("button", { name: "Submit" }).click();
    await expect(card.getByText("RAG is required.")).toBeVisible();

    // 4. Submit it Red: the header's health follows.
    await card
      .getByRole("radiogroup", { name: "RAG" })
      .getByText("Red", { exact: true })
      .click();
    await card
      .getByRole("textbox", { name: "Key update" })
      .fill(`e2e ${Date.now()}`);
    await card.getByRole("button", { name: "Submit" }).click();
    await expect(dash.toast("Status submitted")).toBeVisible({
      timeout: 30_000,
    });
    await expect(header(page).locator(".pt-rag")).toContainText(
      `Red · ${monthShort(M, today, L)}`,
    );

    // 5. Back to draft: health is what it was.
    await card.getByRole("button", { name: "Back to draft" }).click();
    await expect(dash.toast("Status back to draft")).toBeVisible({
      timeout: 30_000,
    });
    await expect(
      header(page).locator(".pt-rag, .pt-health").first(),
    ).toContainText(healthBefore.replace(/^\W+/, ""));

    // 6. The portfolio shows the draft.
    await dash.allProjectsLink().click();
    const row = portfolio(page)
      .getByRole("row")
      .filter({ has: dash.titleLink(title!) });
    await expect(monthCell(row, await monthCellIndex(page))).toHaveText(
      "Draft",
      { timeout: 30_000 },
    );
  } finally {
    // 7. Cleanup, even after a failed step.
    if (projectId) await deleteStatus(page, projectId);
  }
});
