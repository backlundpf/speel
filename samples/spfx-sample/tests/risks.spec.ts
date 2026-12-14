import { test, expect } from "./fixtures/auth.fixtures";
import type { Locator, Page } from "@playwright/test";
import { ProjectDashboardPage } from "./pages/projectDashboard.page";

// A missing control fails the step in 30s rather than hanging until the test times out.
test.use({ viewport: { width: 1600, height: 1000 }, actionTimeout: 30_000 });

/**
 * Live coverage of a risk's life on a real SharePoint site: raised on a seeded project's
 * Risks tab, mitigated with a written-in strategy, found in the portfolio register, closed
 * out of it, and deleted. Self-cleaning: the risk it raises (and its mitigation) are deleted
 * at the end, or in the `finally` when a step fails. Needs the AddRisks migration and the
 * seed (`window.pd.migrations.up()`, `window.pd.seed()` on the admin page).
 */

const PROJECT = "Customer Portal"; // a seeded project, open (Active)

const choose = (scope: Locator, field: string, option: string) =>
  scope
    .getByRole("radiogroup", { name: field })
    .getByText(option, { exact: true })
    .click();

const risksTable = (page: Page) => page.locator('[data-feature="risks.table"]');
const register = (page: Page) =>
  page.locator('[data-feature="risks.register"]');

/** From anywhere in the app: the project's Risks tab, every risk shown. */
async function openProjectRisks(
  page: Page,
  dash: ProjectDashboardPage,
): Promise<void> {
  await page
    .getByRole("navigation", { name: "Main" })
    .getByRole("button", { name: "Projects" })
    .click();
  await dash.titleLink(PROJECT).click();
  await expect(dash.workspaceHeading(PROJECT)).toBeVisible({ timeout: 30_000 });
  await dash.workspaceSections().getByRole("tab", { name: "Risks" }).click();
  await page
    .getByRole("group", { name: "Show" })
    .getByRole("button", { name: "All" })
    .click();
  await expect(risksTable(page)).toBeVisible();
}

/** Delete the risk titled `title` from the project's Risks tab, if it is there. */
async function deleteRisk(
  page: Page,
  dash: ProjectDashboardPage,
  title: string,
): Promise<void> {
  // A failed step can leave a form or panel open over the navigation.
  for (let i = 0; i < 3; i++) await page.keyboard.press("Escape");
  await openProjectRisks(page, dash);
  const row = risksTable(page).getByRole("row").filter({ hasText: title });
  if ((await row.count()) === 0) return;
  await row.getByRole("button", { name: "Delete", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Delete risk?" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(dash.toast("Risk deleted")).toBeVisible({ timeout: 30_000 });
  await expect(row).toHaveCount(0);
}

test("a risk is raised, mitigated, found in the register, closed and deleted", async ({
  authPage: page,
}) => {
  test.setTimeout(300_000);
  const dash = new ProjectDashboardPage(page);
  await dash.open();
  const title = `E2E risk ${Date.now()}`;

  try {
    // 1. Raise it on the project's Risks tab.
    await openProjectRisks(page, dash);
    await page.getByRole("button", { name: "New risk" }).click();
    const form = dash.panel();
    await dash.fillText(form, "Title", title);
    await choose(form, "Likelihood", "High");
    await choose(form, "Impact", "Medium");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(dash.toast("Risk created")).toBeVisible({ timeout: 30_000 });
    const row = risksTable(page).getByRole("row").filter({ hasText: title });
    await expect(row.locator(".pt-rating")).toContainText("High");

    // 2. Mitigate it, with a strategy that is none of the four.
    await risksTable(page).getByRole("button", { name: title }).click();
    const panel = dash.panel();
    const mitigations = panel.getByRole("region", { name: "Mitigations" });
    await mitigations.getByRole("button", { name: "Add mitigation" }).click();
    const mForm = page.getByRole("dialog", { name: /^New mitigation for R-/ });
    await choose(mForm, "Strategy", "Other");
    await mForm
      .getByRole("radiogroup", { name: "Strategy" })
      .getByRole("textbox")
      .fill("Run a pilot");
    // A multiline field: a textarea, which the page object's text helper does not reach.
    await mForm
      .getByRole("textbox", { name: /^Action plan/ })
      .fill("Pilot with one team");
    await mForm.getByRole("button", { name: "Save" }).click();
    await expect(dash.toast("Mitigation added")).toBeVisible({
      timeout: 30_000,
    });
    await expect(
      mitigations.getByRole("row").filter({ hasText: "Run a pilot" }),
    ).toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);

    // 3. Find it in the portfolio register, under its project.
    await page
      .getByRole("navigation", { name: "Main" })
      .getByRole("button", { name: "Risks" })
      .click();
    const inRegister = register(page)
      .getByRole("row")
      .filter({ hasText: title });
    await expect(inRegister).toHaveCount(1, { timeout: 30_000 });
    await expect(inRegister).toContainText(PROJECT);

    // 4. Close it from the register: it leaves the register.
    await register(page).getByRole("button", { name: title }).click();
    await dash.panel().getByRole("button", { name: "Close risk" }).click();
    await page
      .getByRole("dialog", { name: /^Close R-/ })
      .getByRole("button", { name: "Save" })
      .click();
    await expect(dash.toast("Risk closed")).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press("Escape");
    await expect(inRegister).toHaveCount(0, { timeout: 30_000 });
  } finally {
    // 5. Delete it (and its mitigation) — the cleanup, even after a failed step.
    await deleteRisk(page, dash, title);
  }
});
