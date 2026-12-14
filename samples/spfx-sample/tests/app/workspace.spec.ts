import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./harness";
import {
  addMonths,
  monthKey,
  monthName,
  monthShort,
} from "../../src/app/status/months";

// The fixture's statuses sit relative to the current month.
const today = new Date();
const M1 = addMonths(monthKey(today), -1);

const sections = (page: Page) =>
  page.getByRole("tablist", { name: "Project sections" });
const tab = (page: Page, name: string) =>
  sections(page).getByRole("tab", { name, exact: true });
const header = (page: Page) =>
  page.locator('[data-feature="workspace.header"]');
const historyLength = (page: Page) => page.evaluate(() => history.length);
const portfolio = (page: Page) =>
  page.locator('[data-feature="portfolio.table"]');

test("a project link opens its workspace on the Overview", async ({ page }) => {
  await openApp(page, "?project=1");
  await expect(
    page.getByRole("heading", { name: "Intranet refresh", level: 2 }),
  ).toBeVisible();
  await expect(tab(page, "Overview")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel", { name: "Overview" })).toContainText(
    "Replace the intranet home page",
  );
});

test("the header shows status, health and the project's facts", async ({
  page,
}) => {
  await openApp(page, "?project=1");
  const h = header(page);
  await expect(h.locator(".pt-pill")).toHaveText("Active");
  // Health is the latest submitted status's RAG and month, not the schedule's.
  await expect(h.locator(".pt-rag")).toContainText(
    `Yellow · ${monthShort(M1, today, "en-US")}`,
  );
  await expect(h.locator(".pt-rag [data-icon-name]")).toHaveCount(1);
  await expect(h.getByText("On track", { exact: true })).toHaveCount(0);
  const facts = h.getByRole("list", { name: "Project facts" });
  await expect(facts).toContainText("Avery Park");
  await expect(facts).toContainText("Due");
  await expect(facts).toContainText("Priority");
  await expect(facts).toContainText("Medium");
  await expect(facts).toContainText("Northwind rollout");
});

test("with only a draft, health is the schedule's, and says so", async ({
  page,
}) => {
  await openApp(page, "?project=2");
  const h = header(page);
  await expect(h.locator(".pt-health")).toContainText("Late");
  await expect(h).toContainText("· schedule");
  await expect(h.locator(".pt-rag")).toHaveCount(0);
});

test("a locked status counts as reported health", async ({ page }) => {
  await openApp(page, "?project=3");
  await expect(header(page).locator(".pt-rag")).toContainText(
    `Green · ${monthShort(M1, today, "en-US")}`,
  );
});

test("switching section names it in the URL without adding a Back step", async ({
  page,
}) => {
  await openApp(page, "?project=1");
  await expect(sections(page)).toBeVisible();
  const before = await historyLength(page);
  await tab(page, "Tasks").click();
  await expect(page).toHaveURL(/tab=tasks/);
  await expect(tab(page, "Tasks")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel", { name: "Tasks" })).toBeVisible();
  expect(await historyLength(page)).toBe(before);
});

test("the sections work from the keyboard", async ({ page }) => {
  await openApp(page, "?project=1");
  await tab(page, "Overview").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, "Milestones")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/tab=milestones/);
  await expect(tab(page, "Milestones")).toHaveAttribute(
    "aria-selected",
    "true",
  );
});

test("opening a project from the portfolio adds one Back step", async ({
  page,
}) => {
  await openApp(page, "");
  await expect(portfolio(page).getByText("Intranet refresh")).toBeVisible();
  const before = await historyLength(page);
  await portfolio(page).getByRole("link", { name: "Intranet refresh" }).click();
  await expect(
    page.getByRole("heading", { name: "Intranet refresh", level: 2 }),
  ).toBeVisible();
  expect(await historyLength(page)).toBe(before + 1);
  await page.goBack();
  await expect(portfolio(page).getByText("Vendor audit")).toBeVisible();
  await expect(page).not.toHaveURL(/project=/);
});

test("the Projects breadcrumb returns to the portfolio", async ({ page }) => {
  await openApp(page, "?project=1");
  await page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("link", { name: "Projects" })
    .click();
  await expect(portfolio(page).getByText("Vendor audit")).toBeVisible();
});

test("an unknown section opens the Overview", async ({ page }) => {
  await openApp(page, "?project=1&tab=bogus");
  await expect(tab(page, "Overview")).toHaveAttribute("aria-selected", "true");
});

test("Edit project changes the project in a panel and retitles the workspace", async ({
  page,
}) => {
  await openApp(page, "?project=1");
  await header(page).getByRole("button", { name: "Edit project" }).click();
  const form = page.getByRole("dialog", { name: "Edit: Intranet refresh" });
  await form.getByRole("textbox", { name: "Title" }).fill("Intranet refresh 2");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Project saved")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Intranet refresh 2", level: 2 }),
  ).toBeVisible();
});

test("More › Delete project asks, deletes, and returns to the portfolio", async ({
  page,
}) => {
  await openApp(page, "?project=2");
  await header(page)
    .getByRole("button", { name: "More project actions" })
    .click();
  await page.getByRole("menuitem", { name: "Delete project" }).click();
  await page
    .getByRole("dialog", { name: "Delete project?" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(page.getByText("Project deleted")).toBeVisible();
  await expect(portfolio(page).getByText("Intranet refresh")).toBeVisible();
  await expect(portfolio(page).getByText("Vendor audit")).toHaveCount(0);
  await expect(page).not.toHaveURL(/project=/);
});

test("More › Copy link copies the project's link", async ({ page }) => {
  // app.test is not a secure origin, so the page has no clipboard: stand one in.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text: string) => {
          (window as unknown as { __copied: string }).__copied = text;
        },
      },
    });
  });
  // The showcase's parameters are a viewer's choice, not part of the project's link.
  await openApp(page, "?showcase=1&skin=shadcn&project=1&tab=files&tasks=list");
  await header(page)
    .getByRole("button", { name: "More project actions" })
    .click();
  await page.getByRole("menuitem", { name: "Copy link" }).click();
  await expect(page.getByText("Link copied")).toBeVisible();
  const copied = await page.evaluate(
    () => (window as unknown as { __copied: string }).__copied,
  );
  expect(copied).toMatch(/[?&]project=1(&|$)/);
  expect(copied).not.toMatch(/tab=|tasks=|showcase=|skin=/);
});

test("Back to a project deleted since opens the portfolio, not a stale copy", async ({
  page,
}) => {
  await openApp(page, "?project=2");
  await expect(
    page.getByRole("heading", { name: "Vendor audit", level: 2 }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("link", { name: "Projects" })
    .click();
  await portfolio(page)
    .getByRole("row")
    .filter({ hasText: "Vendor audit" })
    .getByRole("button", { name: "Delete" })
    .click();
  await page
    .getByRole("dialog", { name: "Delete project?" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(page.getByText("Project deleted")).toBeVisible();
  await page.goBack();
  await expect(portfolio(page).getByText("Intranet refresh")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Vendor audit", level: 2 }),
  ).toHaveCount(0);
  await expect(page).not.toHaveURL(/project=/);
});

test("a link to a project that does not exist drops its section too", async ({
  page,
}) => {
  await openApp(page, "?project=999&tab=files");
  await expect(portfolio(page)).toBeVisible();
  await expect
    .poll(() => new URL(page.url()).searchParams.has("tab"))
    .toBe(false);
});

test.describe("overview", () => {
  const card = (page: Page, name: string) =>
    page.getByRole("tabpanel").getByRole("group", { name, exact: true });

  test("Latest status leads the right column", async ({ page }) => {
    await openApp(page, "?project=1");
    const latest = card(page, "Latest status");
    await expect(latest.locator(".pt-rag")).toContainText("Yellow");
    await expect(latest).toContainText(monthName(M1, today, "en-US"));
    await expect(latest).toContainText("Build under way; content is late");
    await expect(
      page.locator('[data-feature="overview.latestStatus"]'),
    ).toBeVisible();
    // First in its column: above Progress.
    const top = async (name: string) =>
      (await card(page, name).boundingBox())!.y;
    expect(await top("Latest status")).toBeLessThan(await top("Progress"));
  });

  test("Open status opens the Status tab without a Back step", async ({
    page,
  }) => {
    await openApp(page, "?project=1");
    const open = card(page, "Latest status").getByRole("link", {
      name: "Open status",
    });
    await expect(open).toHaveAttribute("href", /tab=status/);
    const before = await historyLength(page);
    await open.click();
    await expect(tab(page, "Status")).toHaveAttribute("aria-selected", "true");
    expect(await historyLength(page)).toBe(before);
  });

  test("a project with no submitted status says so", async ({ page }) => {
    await openApp(page, "?project=2");
    await expect(card(page, "Latest status")).toContainText(
      "No status submitted yet.",
    );
  });

  test("Top risks lists the open risks, highest rated first", async ({
    page,
  }) => {
    await openApp(page, "?project=1");
    const top = page.locator('[data-feature="overview.topRisks"]');
    await expect(card(page, "Top risks")).toBeVisible();
    await expect(top.locator(".pt-list-row")).toHaveCount(2);
    await expect(top.locator(".pt-list-row").nth(0)).toContainText("R-01");
    await expect(top.locator(".pt-list-row").nth(0)).toContainText("High");
    await expect(top.locator(".pt-list-row").nth(1)).toContainText("R-02");
    await expect(top).not.toContainText("Budget overrun");
  });

  test("All risks opens the Risks tab without a Back step", async ({
    page,
  }) => {
    await openApp(page, "?project=1");
    const all = card(page, "Top risks").getByRole("link", {
      name: "All risks",
    });
    await expect(all).toHaveAttribute("href", /tab=risks/);
    const before = await historyLength(page);
    await all.click();
    await expect(tab(page, "Risks")).toHaveAttribute("aria-selected", "true");
    expect(await historyLength(page)).toBe(before);
  });

  test("a project whose risks are all closed has no top risks", async ({
    page,
  }) => {
    await openApp(page, "?project=2&tab=risks");
    await page
      .locator('[data-feature="risks.table"]')
      .getByRole("button", { name: "Missing contracts" })
      .click();
    const panel = page.locator(".ms-Panel-main");
    await panel.getByRole("button", { name: "Close risk" }).click();
    await page
      .getByRole("dialog", { name: "Close R-04" })
      .getByRole("button", { name: "Save" })
      .click();
    await expect(page.getByText("Risk closed")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await tab(page, "Overview").click();
    await expect(card(page, "Top risks")).toContainText("No open risks.");
  });

  test("its cards are titled groups, not page landmarks", async ({ page }) => {
    await openApp(page, "?project=1");
    await expect(card(page, "About")).toBeVisible();
    await expect(page.getByRole("tabpanel").getByRole("region")).toHaveCount(0);
  });

  test("a project with no tasks says so in Progress", async ({ page }) => {
    await openApp(page, "?project=3");
    const progress = card(page, "Progress");
    await expect(progress).toContainText("No tasks yet.");
    await expect(progress.getByRole("progressbar")).toHaveCount(0);
    await expect(progress.getByRole("link")).toHaveCount(0);
  });

  test("is a summary: about, details, progress, milestones and team", async ({
    page,
  }) => {
    await openApp(page, "?project=1");
    await expect(card(page, "About")).toContainText(
      "Replace the intranet home page",
    );
    // The header already shows these; Details does not repeat them.
    for (const label of ["Title", "Status", "Owner"])
      await expect(
        card(page, "Details").getByText(label, { exact: true }),
      ).toHaveCount(0);
    await expect(card(page, "Progress")).toContainText("1 of 4 tasks done");
    await expect(card(page, "Next milestones")).toContainText("Go live");
    await expect(card(page, "Next milestones")).not.toContainText(
      "Design sign-off",
    );
    await expect(card(page, "Team")).toContainText("Avery Park");
    await expect(card(page, "Team")).toContainText("Owner");
    // Nothing editable on a summary: editing is the header's Edit project.
    await expect(
      page.getByRole("tabpanel").getByRole("button", { name: "Edit" }),
    ).toHaveCount(0);
  });

  test("a status count opens the board", async ({ page }) => {
    await openApp(page, "?project=1");
    await card(page, "Progress")
      .getByRole("link", { name: "In Progress (1)" })
      .click();
    await expect(page).toHaveURL(/tab=tasks/);
    await expect(page.locator('[data-feature="tasks.board"]')).toBeVisible();
  });

  test("details shows only what is recorded", async ({ page }) => {
    await openApp(page, "?project=3");
    await expect(
      card(page, "Details").getByText("Budget", { exact: true }),
    ).toBeVisible();
    await openApp(page, "?project=1");
    await expect(
      card(page, "Details").getByText("Budget", { exact: true }),
    ).toHaveCount(0);
  });

  test("a project with little recorded reads as such, not as an error", async ({
    page,
  }) => {
    await openApp(page, "?project=2");
    await expect(card(page, "Next milestones")).toContainText(
      "No milestones coming up",
    );
    await expect(card(page, "Team")).toContainText("No owner yet");
    await expect(card(page, "About")).toContainText("No objective yet");
    await expect(card(page, "Progress")).toContainText("0 of 1 tasks done");
  });

  test("an edit from the header shows in the summary", async ({ page }) => {
    await openApp(page, "?project=1");
    await header(page).getByRole("button", { name: "Edit project" }).click();
    const form = page.getByRole("dialog", { name: "Edit: Intranet refresh" });
    await form
      .getByRole("textbox", { name: "Objective" })
      .fill("A faster home page");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(card(page, "About")).toContainText("A faster home page");
  });
});

test("the breadcrumb back to Projects leaves the project's section settings behind", async ({
  page,
}) => {
  await openApp(page, "?project=1&tab=tasks&tasks=list");
  await expect(
    page.getByRole("heading", { name: "Intranet refresh", level: 2 }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Breadcrumb" })
    .getByRole("link", { name: "Projects", exact: true })
    .click();
  await expect(page.getByRole("button", { name: "New project" })).toBeVisible();
  await expect(page).not.toHaveURL(/tasks=list/);
});
