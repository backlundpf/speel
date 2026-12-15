import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./harness";
import {
  addMonths,
  monthKey,
  monthName,
  monthShort,
} from "../../src/app/status/months";

// `?portal=1`: the customer portal over a provider that reads as a Contoso customer (see
// appFixture.tsx). Contoso's "Contoso portal site" has three tasks, two milestones, a file in
// Specs, and statuses Locked (M-3, Green), Submitted (M-2, Yellow) and Draft (M-1, Red). A risk
// and a task comment on it sit in lists the customer cannot read; window.__refused logs every
// attempt. Fabrikam's project and the internal projects are not the customer's.

const today = new Date();
const M = monthKey(today);
const name = (key: string) => monthName(key, today, "en-US");

type W = { __refused: string[]; __portal: { project: number } };
const refused = (page: Page): Promise<string[]> =>
  page.evaluate(() => [...(window as unknown as W).__refused]);
const portalProject = (page: Page): Promise<number> =>
  page.evaluate(() => (window as unknown as W).__portal.project);

const sections = (page: Page) =>
  page.getByRole("tablist", { name: "Project sections" });
const tab = (page: Page, label: string) =>
  sections(page).getByRole("tab", { name: label, exact: true });
const panel = (page: Page) => page.getByRole("tabpanel");
const header = (page: Page) =>
  page.locator('[data-feature="workspace.header"]');
const projectsList = (page: Page) =>
  page.locator('[data-feature="portfolio.table"]');
/** Every control that would change something. */
const editControls = (page: Page) =>
  page.getByRole("button", { name: /\b(New|Edit|Delete|Upload|Add)\b/ });

async function openPortalProject(page: Page, search = "?portal=1") {
  await openApp(page, search);
  await projectsList(page)
    .getByRole("link", { name: "Contoso portal site" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Contoso portal site", level: 2 }),
  ).toBeVisible();
}

test.describe("the customer portal", () => {
  test("lists only the customer's projects", async ({ page }) => {
    await openApp(page, "?portal=1");
    // What the live smoke (tests/portalSmoke.spec.ts) looks for.
    await expect(
      page.getByRole("heading", { name: "Customer Portal", level: 2 }),
    ).toBeVisible();
    await expect(
      page.getByRole("searchbox", { name: "Search", exact: true }),
    ).toBeVisible();
    const list = projectsList(page);
    await expect(
      list.getByRole("link", { name: "Contoso portal site" }),
    ).toBeVisible();
    for (const other of [
      "Fabrikam rollout plan",
      "Intranet refresh",
      "Vendor audit",
      "Legacy archive",
    ])
      await expect(list.getByText(other)).toHaveCount(0);
    expect(await refused(page)).toEqual([]);
  });

  test("a project shows exactly the portal's sections", async ({ page }) => {
    await openPortalProject(page);
    await expect(sections(page).getByRole("tab")).toHaveText([
      "Overview",
      "Milestones",
      "Tasks",
      "Files",
      "Status",
    ]);
    await expect(tab(page, "Overview")).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });

  test("the header's health is the newest submitted status, never the draft", async ({
    page,
  }) => {
    await openPortalProject(page);
    await expect(header(page).locator(".pt-rag")).toContainText(
      `Yellow · ${monthShort(addMonths(M, -2), today, "en-US")}`,
    );
    await expect(header(page)).not.toContainText("Red");
  });

  test("Overview shows what the project is for, its progress, milestones and team, but no risks", async ({
    page,
  }) => {
    await openPortalProject(page);
    const p = panel(page);
    await expect(p).toContainText("A self-service portal for Contoso's staff");
    await expect(p).toContainText("Build under way");
    await expect(p).toContainText("1 of 3 tasks done");
    await expect(p).toContainText("Portal live");
    await expect(p).toContainText("Avery Park");
    await expect(p.getByText("Top risks")).toHaveCount(0);
    await expect(page.getByText("Contoso sign-off slips")).toHaveCount(0);
  });

  test("Milestones lists the project's milestones", async ({ page }) => {
    await openPortalProject(page);
    await tab(page, "Milestones").click();
    await expect(panel(page)).toContainText("Portal design approved");
    await expect(panel(page)).toContainText("Portal live");
  });

  test("Tasks shows a board nobody can drag, and a list", async ({ page }) => {
    await openPortalProject(page);
    await tab(page, "Tasks").click();
    const board = page.locator('[data-feature="tasks.board"]');
    for (const t of [
      "Write the brief",
      "Build the portal",
      "Approve the design",
    ])
      await expect(board.getByRole("group", { name: t })).toBeVisible();
    await expect(board.locator("[draggable]")).toHaveCount(0);
    await page.getByRole("button", { name: "List" }).click();
    const list = page.locator('[data-feature="tasks.list"]');
    await expect(list).toContainText("Build the portal");
    await expect(list).toContainText("Approve the design");
  });

  test("a task opens read-only, with no comments", async ({ page }) => {
    await openPortalProject(page);
    await tab(page, "Tasks").click();
    await page
      .getByRole("button", { name: "Build the portal", exact: true })
      .click();
    const dialog = page.getByRole("dialog", { name: "Build the portal" });
    await expect(dialog).toContainText("Pages, navigation and search");
    await expect(dialog).toContainText("In Progress");
    await expect(dialog.getByText("Comments")).toHaveCount(0);
    await expect(page.getByText("Internal: chase Contoso")).toHaveCount(0);
    await expect(editControls(page)).toHaveCount(0);
  });

  test("the team's own figures never show: budget, repository, cost, billing, estimates", async ({
    page,
  }) => {
    const internal =
      /Budget|250,000|Repository|example\.com|Public|Estimate|Cost|4,000|Billable|Effort/;
    await openApp(page, "?portal=1");
    const list = projectsList(page);
    await expect(
      list.getByRole("link", { name: "Contoso portal site" }),
    ).toBeVisible();
    await expect(
      list.getByRole("columnheader", { name: /Budget/ }),
    ).toHaveCount(0);
    await expect(list).not.toContainText("250,000");
    await list.getByRole("link", { name: "Contoso portal site" }).click();
    // Overview's Details card.
    await expect(panel(page)).toContainText("Avery Park");
    await expect(panel(page)).not.toContainText(internal);
    // A task's view and the task list.
    await tab(page, "Tasks").click();
    await page
      .getByRole("button", { name: "Build the portal", exact: true })
      .click();
    const dialog = page.getByRole("dialog", { name: "Build the portal" });
    await expect(dialog).toContainText("Pages, navigation and search");
    await expect(dialog).not.toContainText(internal);
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await page.getByRole("button", { name: "List" }).click();
    const tasks = page.locator('[data-feature="tasks.list"]');
    await expect(tasks).toContainText("Build the portal");
    await expect(
      tasks.getByRole("columnheader", { name: /Estimate/ }),
    ).toHaveCount(0);
  });

  test("Files lists the file, opening it in SharePoint, under its folder", async ({
    page,
  }) => {
    await openPortalProject(page);
    await tab(page, "Files").click();
    const link = panel(page).getByRole("link", { name: "portal-spec.docx" });
    await expect(link).toHaveAttribute(
      "href",
      /\/ProjectArtifacts\/customer-1\/Specs\/portal-spec\.docx$/,
    );
    await expect(link).toHaveAttribute("target", "_blank");
    // The customer's own folder is never shown.
    await expect(panel(page)).toContainText("Specs");
    await expect(panel(page)).not.toContainText("customer-1");
  });

  test("Status lists the locked and submitted statuses, newest first, and no draft", async ({
    page,
  }) => {
    await openPortalProject(page);
    await tab(page, "Status").click();
    const p = panel(page);
    // Data rows only: each opens its month.
    const rows = p.getByRole("row").filter({
      hasText: new RegExp(
        [-1, -2, -3].map((n) => name(addMonths(M, n))).join("|"),
      ),
    });
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText(name(addMonths(M, -2)));
    await expect(rows.nth(0)).toContainText("Submitted");
    await expect(rows.nth(1)).toContainText(name(addMonths(M, -3)));
    await expect(rows.nth(1)).toContainText("Locked");
    await expect(p).not.toContainText(name(addMonths(M, -1)));
    await expect(p).not.toContainText("Draft");
  });

  test("nothing in the portal reads a list the customer cannot, and nothing edits", async ({
    page,
  }) => {
    await openPortalProject(page);
    await expect(editControls(page)).toHaveCount(0);
    for (const label of [
      "Milestones",
      "Tasks",
      "Files",
      "Status",
      "Overview",
    ]) {
      await tab(page, label).click();
      await expect(tab(page, label)).toHaveAttribute("aria-selected", "true");
      await expect(page.locator(".ms-Spinner")).toHaveCount(0);
      await expect(editControls(page), label).toHaveCount(0);
    }
    await tab(page, "Tasks").click();
    await page
      .getByRole("button", { name: "Build the portal", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toContainText(
      "Pages, navigation and search",
    );
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "List" }).click();
    await expect(page.locator('[data-feature="tasks.list"]')).toContainText(
      "Write the brief",
    );
    await tab(page, "Files").click();
    await expect(
      panel(page).getByRole("link", { name: "portal-spec.docx" }),
    ).toBeVisible();
    await tab(page, "Status").click();
    await panel(page)
      .getByRole("button", { name: name(addMonths(M, -2)) })
      .click();
    await expect(page.getByRole("dialog")).toContainText("Build under way");
    await expect(editControls(page)).toHaveCount(0);
    expect(await refused(page)).toEqual([]);
  });

  test("a team-only place in the URL lands on the projects list", async ({
    page,
  }) => {
    const id = 5;
    for (const search of [
      "?portal=1&tab=risks",
      "?portal=1&view=reports",
      `?portal=1&project=${id}&tab=risks`,
      `?portal=1&view=risks&project=${id}`,
    ]) {
      await openApp(page, "?portal=1");
      const before = await page.evaluate(() => history.length);
      await openApp(page, search);
      await expect(
        projectsList(page).getByRole("link", { name: "Contoso portal site" }),
        search,
      ).toBeVisible();
      await expect(sections(page)).toHaveCount(0);
      // The address bar is corrected in place: no team-only place left in it, no extra
      // Back step to land on it again.
      await expect(page).not.toHaveURL(/tab=|view=|project=/);
      expect(await page.evaluate(() => history.length), search).toBe(
        before + 1,
      );
      expect(await portalProject(page)).toBe(id);
      expect(await refused(page), search).toEqual([]);
    }
  });

  test("a project link opens its section", async ({ page }) => {
    await openApp(page, "?portal=1");
    const id = await portalProject(page);
    await openApp(page, `?portal=1&project=${id}&tab=milestones`);
    await expect(tab(page, "Milestones")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(panel(page)).toContainText("Portal live");
  });

  test("a project the customer cannot read lands on the list", async ({
    page,
  }) => {
    await openApp(page, "?portal=1&project=1");
    await expect(
      projectsList(page).getByRole("link", { name: "Contoso portal site" }),
    ).toBeVisible();
    await expect(page.getByText("Intranet refresh")).toHaveCount(0);
  });

  test("with only a draft, Status says there is none yet and health is the schedule's", async ({
    page,
  }) => {
    await openPortalProject(page, "?portal=draft");
    await expect(header(page).locator(".pt-rag")).toHaveCount(0);
    await expect(header(page)).toContainText("· schedule");
    await expect(panel(page)).toContainText("No status submitted yet.");
    await tab(page, "Status").click();
    await expect(panel(page)).toContainText("No status yet");
    await expect(panel(page)).not.toContainText("Draft");
  });
});

// `?portal=1&as=team`: the portal for a team member, who can read every list. It still shows
// only customer projects, and still never shows a risk, a comment or a draft.
test.describe("the customer portal, opened by a team member", () => {
  test("lists every customer's projects and no internal one", async ({
    page,
  }) => {
    await openApp(page, "?portal=1&as=team");
    const list = projectsList(page);
    await expect(
      list.getByRole("link", { name: "Contoso portal site" }),
    ).toBeVisible();
    await expect(
      list.getByRole("link", { name: "Fabrikam rollout plan" }),
    ).toBeVisible();
    for (const internal of [
      "Intranet refresh",
      "Vendor audit",
      "Legacy archive",
    ])
      await expect(list.getByText(internal)).toHaveCount(0);
  });

  test("shows no risk, comment or draft", async ({ page }) => {
    await openPortalProject(page, "?portal=1&as=team");
    await expect(page.getByText("Contoso sign-off slips")).toHaveCount(0);
    await tab(page, "Tasks").click();
    await page
      .getByRole("button", { name: "Build the portal", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toContainText(
      "Pages, navigation and search",
    );
    await expect(page.getByText("Internal: chase Contoso")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await tab(page, "Status").click();
    await expect(panel(page)).not.toContainText("Draft");
    await expect(panel(page)).not.toContainText(name(addMonths(M, -1)));
    await expect(header(page)).not.toContainText("Red");
  });

  test("an internal project's link lands on the list", async ({ page }) => {
    await openApp(page, "?portal=1&as=team&project=1");
    await expect(
      projectsList(page).getByRole("link", { name: "Contoso portal site" }),
    ).toBeVisible();
    await expect(sections(page)).toHaveCount(0);
  });
});
