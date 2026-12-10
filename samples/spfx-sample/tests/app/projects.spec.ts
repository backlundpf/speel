import { test, expect } from "@playwright/test";
import { historyAdded, openApp, trackHistory } from "./harness";
import { addMonths, monthKey, monthShort } from "../../src/app/status/months";

// The fixture's statuses sit relative to the current month.
const today = new Date();
const M = monthKey(today);
const short = (key: string) => monthShort(key, today, "en-US");
const monthStatus = `${short(M)} status`;

test("the default view lists open projects and leaves completed ones out", async ({
  page,
}) => {
  await openApp(page, "");
  const table = page.locator('[data-feature="portfolio.table"]');
  await expect(table.getByText("Intranet refresh")).toBeVisible();
  await expect(table.getByText("Vendor audit")).toBeVisible();
  await expect(table.getByText("Legacy archive")).toHaveCount(0);
});

test("the All projects view includes completed projects", async ({ page }) => {
  await openApp(page, "");
  await page.getByRole("button", { name: /Open projects/ }).click();
  await page.getByRole("menuitemcheckbox", { name: "All projects" }).click();
  await expect(
    page
      .locator('[data-feature="portfolio.table"]')
      .getByText("Legacy archive"),
  ).toBeVisible();
});

test("an overdue project reads Late", async ({ page }) => {
  await openApp(page, "");
  const row = page.getByRole("row").filter({ hasText: "Vendor audit" });
  await expect(row.getByText("Late", { exact: true })).toBeVisible();
  // Its only status is a draft: health is the schedule's, and says so.
  await expect(row).toContainText("· schedule");
});

test("a link to a project that does not exist opens the portfolio, and Back leaves", async ({
  page,
}) => {
  await trackHistory(page);
  await openApp(page, "?project=999");
  await expect(
    page
      .locator('[data-feature="portfolio.table"]')
      .getByText("Intranet refresh"),
  ).toBeVisible();
  await expect(page).not.toHaveURL(/project=/);
  // Dropped in place: no history entry for Back to return to the bad link through.
  expect(await historyAdded(page)).toBe(0);
});

test("a link to a project opens it", async ({ page }) => {
  await openApp(page, "?project=1");
  await expect(
    page.getByRole("heading", { name: "Intranet refresh" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/project=1/);
});

test("New project is offered", async ({ page }) => {
  await openApp(page, "");
  await expect(page.getByRole("button", { name: "New project" })).toBeVisible();
});

test("grouping by status folds the rows under status headers", async ({
  page,
}) => {
  await openApp(page, "?g=status");
  const table = page.locator('[data-feature="portfolio.table"]');
  await expect(
    table.getByRole("row").filter({ hasText: /Active.*\(2\)|Active\s*2/ }),
  ).toHaveCount(1);
});

const rowOf = (page: import("@playwright/test").Page, title: string) =>
  page
    .locator('[data-feature="portfolio.table"]')
    .getByRole("row")
    .filter({ hasText: title });

test("deleting a project asks first, and Cancel keeps it", async ({ page }) => {
  await openApp(page, "");
  await rowOf(page, "Vendor audit")
    .getByRole("button", { name: "Delete" })
    .click();
  const ask = page.getByRole("dialog", { name: "Delete project?" });
  await expect(ask).toBeAttached();
  await ask.getByRole("button", { name: "Cancel" }).click();
  await expect(rowOf(page, "Vendor audit")).toHaveCount(1);

  await rowOf(page, "Vendor audit")
    .getByRole("button", { name: "Delete" })
    .click();
  await page
    .getByRole("dialog", { name: "Delete project?" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(rowOf(page, "Vendor audit")).toHaveCount(0);
});

test("a delete that fails leaves nothing pending for the next save", async ({
  page,
}) => {
  await openApp(page, "");
  await page.evaluate(() => {
    (
      window as unknown as { __provider: { failDeletes: boolean } }
    ).__provider.failDeletes = true;
  });
  await rowOf(page, "Vendor audit")
    .getByRole("button", { name: "Delete" })
    .click();
  await page
    .getByRole("dialog", { name: "Delete project?" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(page.getByText("Delete failed")).toBeVisible();
  const pending = await page.evaluate(() =>
    (
      window as unknown as {
        __ctx: { changeTracker: { hasChanges(): boolean } };
      }
    ).__ctx.changeTracker.hasChanges(),
  );
  expect(pending).toBe(false);
  await expect(rowOf(page, "Vendor audit")).toHaveCount(1);
});

for (const bad of ["abc", "0", "1.5"]) {
  test(`a project link that cannot name a project (?project=${bad}) is dropped`, async ({
    page,
  }) => {
    await trackHistory(page);
    await openApp(page, `?project=${bad}`);
    await expect(
      page.getByRole("button", { name: "New project" }),
    ).toBeVisible();
    await expect(page).not.toHaveURL(/project=/);
    expect(await historyAdded(page)).toBe(0);
  });
}

/** What still points at a project: its tasks, milestones, risks, statuses and files, and every comment
 *  and mitigation (the fixture's only comment and its mitigations are on Intranet refresh's
 *  tasks and risks). */
const recordsOf = (page: import("@playwright/test").Page, projectId: number) =>
  page.evaluate(async (id) => {
    type Row = { ProjectId?: number | null };
    type Set = { toArrayAsync(): Promise<Row[]> };
    const ctx = (
      window as unknown as {
        __ctx: Record<
          | "tasks"
          | "milestones"
          | "artifacts"
          | "taskComments"
          | "risks"
          | "mitigations"
          | "statuses",
          Set
        >;
      }
    ).__ctx;
    const mine = async (set: Set) =>
      (await set.toArrayAsync()).filter((r) => r.ProjectId === id).length;
    return {
      tasks: await mine(ctx.tasks),
      milestones: await mine(ctx.milestones),
      files: await mine(ctx.artifacts),
      comments: (await ctx.taskComments.toArrayAsync()).length,
      risks: await mine(ctx.risks),
      mitigations: (await ctx.mitigations.toArrayAsync()).length,
      statuses: await mine(ctx.statuses),
    };
  }, projectId);

test("deleting a project takes its tasks, comments, milestones, risks, statuses and files", async ({
  page,
}) => {
  await openApp(page, "");
  expect(await recordsOf(page, 1)).toEqual({
    tasks: 4,
    milestones: 2,
    files: 1,
    comments: 1,
    risks: 3,
    mitigations: 3,
    statuses: 2,
  });
  await rowOf(page, "Intranet refresh")
    .getByRole("button", { name: "Delete" })
    .click();
  const ask = page.getByRole("dialog", { name: "Delete project?" });
  await expect(ask).toContainText(
    "tasks, milestones, risks, statuses and files",
  );
  await ask.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Project deleted")).toBeVisible();
  expect(await recordsOf(page, 1)).toEqual({
    tasks: 0,
    milestones: 0,
    files: 0,
    comments: 0,
    risks: 0,
    mitigations: 0,
    statuses: 0,
  });
  // Another project's records are untouched.
  expect((await recordsOf(page, 2)).tasks).toBe(1);
  expect((await recordsOf(page, 2)).risks).toBe(1);
  expect((await recordsOf(page, 2)).statuses).toBe(1);
});

test("a project delete that fails removes none of its records", async ({
  page,
}) => {
  await openApp(page, "");
  await page.evaluate(() => {
    (
      window as unknown as { __provider: { failDeletes: boolean } }
    ).__provider.failDeletes = true;
  });
  await rowOf(page, "Intranet refresh")
    .getByRole("button", { name: "Delete" })
    .click();
  await page
    .getByRole("dialog", { name: "Delete project?" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(page.getByText("Delete failed")).toBeVisible();
  expect(await recordsOf(page, 1)).toEqual({
    tasks: 4,
    milestones: 2,
    files: 1,
    comments: 1,
    risks: 3,
    mitigations: 3,
    statuses: 2,
  });
});

test("a project whose status cannot be deleted is kept", async ({ page }) => {
  await openApp(page, "");
  await page.evaluate(() => {
    (
      window as unknown as { __provider: { failDeletesIn: string | null } }
    ).__provider.failDeletesIn = "ProjectStatuses";
  });
  await rowOf(page, "Intranet refresh")
    .getByRole("button", { name: "Delete" })
    .click();
  await page
    .getByRole("dialog", { name: "Delete project?" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(page.getByText("Delete failed")).toBeVisible();
  await expect(rowOf(page, "Intranet refresh")).toHaveCount(1);
  expect((await recordsOf(page, 1)).statuses).toBe(2);
});

test("a project whose file cannot be deleted is kept, so the file is not orphaned", async ({
  page,
}) => {
  await openApp(page, "");
  await page.evaluate(() => {
    (
      window as unknown as { __provider: { failDeletesIn: string | null } }
    ).__provider.failDeletesIn = "ProjectArtifacts";
  });
  await rowOf(page, "Intranet refresh")
    .getByRole("button", { name: "Delete" })
    .click();
  await page
    .getByRole("dialog", { name: "Delete project?" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(page.getByText("Delete failed")).toBeVisible();
  const projectStillThere = await page.evaluate(async () => {
    const ctx = (
      window as unknown as {
        __ctx: { projects: { toArrayAsync(): Promise<{ Id?: number }[]> } };
      }
    ).__ctx;
    return (await ctx.projects.toArrayAsync()).some((p) => p.Id === 1);
  });
  expect(projectStillThere).toBe(true);
  expect((await recordsOf(page, 1)).files).toBe(1);
});

test("a project whose mitigation cannot be deleted is kept, with its risks", async ({
  page,
}) => {
  await openApp(page, "");
  await page.evaluate(() => {
    (
      window as unknown as { __provider: { failDeletesIn: string | null } }
    ).__provider.failDeletesIn = "Mitigations";
  });
  await rowOf(page, "Intranet refresh")
    .getByRole("button", { name: "Delete" })
    .click();
  await page
    .getByRole("dialog", { name: "Delete project?" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(page.getByText("Delete failed")).toBeVisible();
  await expect(rowOf(page, "Intranet refresh")).toHaveCount(1);
  // Mitigations go before their risks: a risk never goes while its mitigations stay, which
  // would leave them pointing at nothing, out of reach of a second delete.
  const left = await recordsOf(page, 1);
  expect(left.mitigations).toBe(3);
  expect(left.risks).toBe(3);
});

test.describe("portfolio layout", () => {
  const table = (page: import("@playwright/test").Page) =>
    page.locator('[data-feature="portfolio.table"]');

  test("shows Title, Status, Health, the month's status, Owner, Due Date and Budget, in that order", async ({
    page,
  }) => {
    await openApp(page, "");
    await expect(table(page).getByText("Vendor audit")).toBeVisible();
    const headers = (
      await table(page).getByRole("columnheader").allInnerTexts()
    )
      // The header's filter glyph is an icon-font character: keep only the words.
      .map((h) => h.replace(/[^\p{L}\p{N} ]/gu, "").trim());
    const wanted = [
      "Title",
      "Status",
      "Health",
      monthStatus,
      "Owner",
      "Due Date",
      "Budget",
    ];
    const at = wanted.map((w) => headers.indexOf(w));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(headers).not.toContain("Priority");
    // Off by default so the view fits a laptop; the column chooser brings it back.
    expect(headers).not.toContain("Program");
    expect(headers).not.toContain("Description");
  });

  // Owner and Program cells are empty in this fixture (the fake provider's auto-expand
  // leaves the table's navigations unloaded — on SharePoint they show), so the owner's
  // persona is checked where the workspace loads it.
  test("a row shows its status as a pill, its health as a badge, and no View action", async ({
    page,
  }) => {
    await openApp(page, "");
    const row = rowOf(page, "Intranet refresh");
    await expect(row.locator(".pt-pill")).toHaveText("Active");
    // Health is the latest submitted status's RAG and month.
    await expect(row.locator(".pt-rag")).toContainText(
      `Yellow · ${short(addMonths(M, -1))}`,
    );
    await expect(row.locator(".pt-health")).toHaveCount(0);
    await expect(row.getByRole("button", { name: "View" })).toHaveCount(0);
  });

  /** A row's cell under the month-status column. */
  const monthCell = async (
    page: import("@playwright/test").Page,
    title: string,
  ) => {
    const headers = (
      await table(page).getByRole("columnheader").allInnerTexts()
    ).map((h) => h.replace(/[^\p{L}\p{N} ]/gu, "").trim());
    return rowOf(page, title)
      .getByRole("gridcell")
      .nth(headers.indexOf(monthStatus));
  };

  test("the month's status says who still owes one", async ({ page }) => {
    await openApp(page, "");
    await expect(table(page).getByText("Vendor audit")).toBeVisible();
    await expect(await monthCell(page, "Intranet refresh")).toHaveText("None");
    await expect(await monthCell(page, "Vendor audit")).toHaveText("Draft");
    // A project that is not open owes nothing.
    await page.getByRole("button", { name: /Open projects/ }).click();
    await page.getByRole("menuitemcheckbox", { name: "All projects" }).click();
    await expect(table(page).getByText("Legacy archive")).toBeVisible();
    await expect(await monthCell(page, "Legacy archive")).toHaveText("—");
  });

  test("statuses that cannot load leave the month's status blank, not None", async ({
    page,
  }) => {
    await openApp(page, "?failReadsIn=ProjectStatuses");
    await expect(table(page).getByText("Vendor audit")).toBeVisible();
    await expect(
      page.getByText("Could not load statuses").first(),
    ).toBeVisible();
    await expect(await monthCell(page, "Intranet refresh")).toHaveText("—");
    // Health falls back to the schedule.
    await expect(
      rowOf(page, "Intranet refresh").locator(".pt-health"),
    ).toContainText("On track");
  });

  test("a status started in the workspace shows back on the portfolio", async ({
    page,
  }) => {
    await openApp(page, "");
    await table(page).getByText("Intranet refresh").click();
    await page.getByRole("tab", { name: "Status" }).click();
    await page
      .getByRole("button", { name: /^Start .* status$/ })
      .first()
      .click();
    await expect(page.getByText("Status started")).toBeVisible();
    await page.goBack();
    await expect(table(page).getByText("Vendor audit")).toBeVisible();
    await expect(await monthCell(page, "Intranet refresh")).toHaveText("Draft");
  });

  test("the Group menu folds the rows and says so in the URL", async ({
    page,
  }) => {
    await openApp(page, "");
    await page.getByRole("button", { name: "Group: None" }).click();
    await page.getByRole("menuitemcheckbox", { name: "Status" }).click();
    await expect(page).toHaveURL(/g=status/);
    await expect(
      page.getByRole("button", { name: "Group: Status" }),
    ).toBeVisible();
  });

  test("New project keeps the team in Basics, and the owner field finds people", async ({
    page,
  }) => {
    await openApp(page, "");
    await page.getByRole("button", { name: "New project" }).click();
    const form = page.getByRole("dialog", { name: "New project" });
    await expect(form.getByText("Basics", { exact: true })).toBeVisible();
    await expect(form.getByText("Team", { exact: true })).toHaveCount(0);
    const owner = form.getByRole("combobox", { name: "Owner" });
    await owner.fill("Av");
    await expect(page.getByText("Avery Park").first()).toBeVisible();
  });
});
