import { test, expect } from "./fixtures/auth.fixtures";
import type { Page } from "@playwright/test";
import { ProjectDashboardPage } from "./pages/projectDashboard.page";
import { addMonths, monthKey, monthName } from "../src/app/status/months";

// A missing control fails the step in 30s rather than hanging until the test times out.
test.use({ viewport: { width: 1600, height: 1000 }, actionTimeout: 30_000 });

/**
 * Live coverage of the monthly report on a real SharePoint site: the Report Managers group
 * is ensured (with the signed-in user in it), the seed's finalised month shows as such, last
 * month is finalised (its statuses lock), printed to PDF, and reopened. Self-cleaning: last
 * month's report and its project rows are deleted, and its statuses unlocked, in the
 * `finally`, through the admin page's context. Needs the AddReports migration and the seed (`window.pd.migrations.up()`,
 * `window.pd.seed()` on the admin page), which finalises the month before last — run in the
 * current calendar month: after a month boundary the months it seeded have moved on.
 */

// The seed's open projects (API Gateway is seeded Complete): each submitted last month.
const SEEDED = [
  "Customer Portal",
  "Mobile Checkout",
  "Data Warehouse Migration",
  "Design System Refresh",
  "Offline Sync",
];

const SECTIONS = [
  "Executive summary",
  "Project summaries",
  "Project detail",
  "Risk register",
  "Mitigation strategies",
  "Significant milestones",
  "Upcoming tasks",
];

const L = "en-US";
const today = new Date();
const M = monthKey(today);
const M1 = addMonths(M, -1);
const M2 = addMonths(M, -2);
const name = (key: string) => monthName(key, today, L);

const header = (page: Page) => page.locator('[data-feature="reports.month"]');
const pill = (page: Page) => header(page).locator(".pt-pill");
const button = (page: Page, text: string) =>
  header(page).getByRole("button", { name: text, exact: true });

async function pickMonth(page: Page, key: string): Promise<void> {
  await header(page).getByRole("combobox", { name: "Month" }).click();
  await page.getByRole("option", { name: name(key), exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`month=${key}`));
}

async function confirmIn(page: Page, title: string, action: string) {
  await page
    .getByRole("dialog", { name: title })
    .getByRole("button", { name: action })
    .click();
}

/** Deletes `month`'s report and its project rows, and unlocks its statuses. */
async function cleanUp(page: Page, month: string): Promise<void> {
  const dash = new ProjectDashboardPage(page);
  await dash.open("admin");
  await page.evaluate(async (m) => {
    type Report = { Id: number; Month: string | null };
    type Entry = { ReportId: number | null };
    type Status = { Month: string | null; State: string | null };
    type Set<T> = { toArrayAsync(): Promise<T[]>; remove(r: T): void };
    const ctx = (
      window as unknown as {
        pd: {
          ctx: {
            reports: Set<Report>;
            reportProjects: Set<Entry>;
            statuses: Set<Status>;
            saveChangesAsync(): Promise<unknown>;
          };
        };
      }
    ).pd.ctx;
    const ids = (await ctx.reports.toArrayAsync())
      .filter((r) => r.Month === m)
      .map((r) => r.Id);
    for (const e of await ctx.reportProjects.toArrayAsync())
      if (ids.includes(e.ReportId ?? -1)) ctx.reportProjects.remove(e);
    for (const s of await ctx.statuses.toArrayAsync())
      if (s.Month === m && s.State === "Locked") s.State = "Submitted";
    await ctx.saveChangesAsync();
    for (const r of await ctx.reports.toArrayAsync())
      if (r.Month === m) ctx.reports.remove(r);
    await ctx.saveChangesAsync();
  }, month);
}

test("a month is finalised, locked, and reopened", async ({
  authPage: page,
}) => {
  test.setTimeout(400_000);
  const dash = new ProjectDashboardPage(page);

  // 1. The group: created or already there, with the signed-in user in it.
  await dash.open("admin");
  const ensure = () =>
    page.evaluate(() =>
      (
        window as unknown as {
          pd: {
            reportManagers(): Promise<{ created: boolean; added: boolean }>;
          };
        }
      ).pd.reportManagers(),
    );
  await ensure();
  // A second run finds the group, with the user in it.
  expect(await ensure()).toEqual({ created: false, added: false });
  // Whatever an earlier, interrupted run left behind.
  await cleanUp(page, M1);

  try {
    // 2. Reports: the seed's finalised month, and last month's submissions.
    await dash.open();
    const nav = page.getByRole("navigation", { name: "Main" });
    await nav.getByRole("button", { name: "Reports" }).click();
    await expect(header(page)).toBeVisible({ timeout: 30_000 });
    await pickMonth(page, M2);
    await expect(pill(page)).toHaveText("Finalised", { timeout: 30_000 });
    await pickMonth(page, M1);
    await expect(pill(page)).toHaveText("Open");
    const progress = page.locator('[data-feature="reports.progress"]');
    await expect(progress).toContainText(/\d+ of \d+ submitted/, {
      timeout: 30_000,
    });
    for (const title of SEEDED)
      await expect(
        progress.locator(".pt-list-row", { hasText: title }),
      ).toContainText("Submitted");

    // 3. Finalise last month.
    await expect(button(page, "Finalise")).toBeEnabled({ timeout: 30_000 });
    await button(page, "Finalise").click();
    await confirmIn(page, `Finalise ${name(M1)}?`, "Finalise");
    await expect(dash.toast(`${name(M1)} finalised`)).toBeVisible({
      timeout: 60_000,
    });
    await expect(pill(page)).toHaveText("Finalised");

    // 3b. Print it: the window holds the whole pack and none of SharePoint's styling, and
    // paginates — a page per section, and one more per open project after the first.
    const [popup] = await Promise.all([
      page.waitForEvent("popup"),
      button(page, "Print").click(),
    ]);
    await expect(popup.locator("section[data-section]")).toHaveCount(7, {
      timeout: 30_000,
    });
    const printed = await popup.locator("body").innerText();
    for (const section of SECTIONS) expect(printed).toContain(section);
    // A document of its own: no SharePoint, Fluent or app styling reached it.
    await expect(
      popup.locator('[class*="ms-"], [class*="pt-"], link[rel="stylesheet"]'),
    ).toHaveCount(0);
    await expect(popup.locator(".rp-watermark")).toHaveCount(0);
    const projects = await popup.locator("article.rp-project").count();
    expect(projects).toBeGreaterThanOrEqual(SEEDED.length);
    // page.pdf() needs headless Chromium.
    if (test.info().project.use.headless !== false) {
      await popup.emulateMedia({ media: "print" });
      const pdf = await popup.pdf({ format: "A4" });
      await test.info().attach("report.pdf", {
        body: pdf,
        contentType: "application/pdf",
      });
      const pages = (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? [])
        .length;
      expect(pages).toBeGreaterThanOrEqual(6 + projects);
    }
    await popup.close();

    // 4. A seeded project's Status tab: last month is past, and locked.
    await nav.getByRole("button", { name: "Projects" }).click();
    await dash.titleLink(SEEDED[0]!).click();
    await expect(dash.workspaceHeading(SEEDED[0]!)).toBeVisible({
      timeout: 30_000,
    });
    await dash.workspaceSections().getByRole("tab", { name: "Status" }).click();
    await expect(
      page
        .locator('[data-feature="status.history"]')
        .getByRole("row", { name: new RegExp(name(M1)) }),
    ).toContainText("Locked", { timeout: 30_000 });

    // 5. Reopen it.
    await nav.getByRole("button", { name: "Reports" }).click();
    await pickMonth(page, M1);
    await expect(pill(page)).toHaveText("Finalised", { timeout: 30_000 });
    await button(page, "Reopen").click();
    await confirmIn(page, `Reopen ${name(M1)}?`, "Reopen");
    await expect(dash.toast(`${name(M1)} reopened`)).toBeVisible({
      timeout: 60_000,
    });
    await expect(pill(page)).toHaveText("Reopened");
  } finally {
    // 6. Cleanup, even after a failed step; a cleanup that fails does not hide why.
    await cleanUp(page, M1).catch((e: unknown) =>
      console.error("cleanup failed:", e),
    );
  }
});
