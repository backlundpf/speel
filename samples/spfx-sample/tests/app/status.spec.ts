import { test, expect, type Page } from "@playwright/test";
import { historyAdded, openApp, trackHistory } from "./harness";
import { addMonths, monthKey, monthName } from "../../src/app/status/months";

// The fixture seeds its statuses relative to the current month, so the labels track the clock.
const L = "en-US";
const today = new Date();
const M = monthKey(today);
const M1 = addMonths(M, -1);
const name = (key: string) => monthName(key, today, L);

type Switch = "failUpdates" | "failInserts";
const flip = (page: Page, key: Switch, value = true) =>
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
type StoredStatus = {
  Id: number;
  ProjectId: number | null;
  Month: string | null;
  Title: string | null;
  State: string | null;
  Rag: string | null;
  KeyUpdate: string | null;
};
/** Every stored status, read from the provider (not the app's own tracked rows). */
const stored = (page: Page): Promise<StoredStatus[]> =>
  page.evaluate(async () => {
    const ctx = (
      window as unknown as {
        __ctx: {
          statuses: {
            asNoTracking(): { toArrayAsync(): Promise<unknown[]> };
          };
        };
      }
    ).__ctx;
    return (await ctx.statuses.asNoTracking().toArrayAsync()) as never;
  });
const seedStatus = (page: Page, row: Record<string, unknown>) =>
  page.evaluate(
    (r) =>
      (
        window as unknown as {
          __provider: { seedRow: (list: object, row: object) => number };
        }
      ).__provider.seedRow({ kind: "title", value: "ProjectStatuses" }, r),
    row,
  );

const card = (page: Page, key: string) =>
  page.getByRole("group", { name: `${name(key)} status` });

test.describe("workspace Status tab", () => {
  test("comes last among the sections", async ({ page }) => {
    await openApp(page, "?project=1&tab=status");
    await expect(
      page.getByRole("tablist", { name: "Project sections" }).getByRole("tab"),
    ).toHaveText([
      "Overview",
      "Tasks",
      "Milestones",
      "Risks",
      "Files",
      "Status",
    ]);
    await expect(
      page.getByRole("tab", { name: "Status", selected: true }),
    ).toBeVisible();
  });

  test("switching to it replaces the place, with no Back step", async ({
    page,
  }) => {
    await trackHistory(page);
    await openApp(page, "?project=1");
    await page.getByRole("tab", { name: "Status" }).click();
    await expect(page).toHaveURL(/tab=status/);
    await expect(card(page, M)).toBeVisible();
    expect(await historyAdded(page)).toBe(0);
  });

  test("opening it never creates a status", async ({ page }) => {
    for (const id of [1, 2, 3]) {
      await openApp(page, `?project=${id}&tab=status`);
      await expect(card(page, M)).toBeVisible();
    }
    expect(await stored(page)).toHaveLength(4);
  });

  test("shows each open month, newest first", async ({ page }) => {
    await openApp(page, "?project=1&tab=status");
    const stack = page.locator('[data-feature="status.month"]');
    await expect(stack.locator(".pt-card-title")).toHaveText([
      `${name(M)} status`,
      `${name(M1)} status`,
    ]);
    // This month has none yet: a Start, saying what it brings over from last month.
    await expect(
      card(page, M).getByRole("button", { name: `Start ${name(M)} status` }),
    ).toBeVisible();
    await expect(card(page, M)).toContainText(`carry over from ${name(M1)}`);
    // Last month's is submitted: its pill and its form.
    await expect(card(page, M1).locator(".pt-pill")).toHaveText("Submitted");
    await expect(
      card(page, M1).getByRole("textbox", { name: "Key update" }),
    ).toHaveValue("Build under way; content is late");
  });

  test("a status shows what the tracker knows beside it", async ({ page }) => {
    await openApp(page, "?project=2&tab=status");
    const facts = card(page, M).getByRole("list", { name: "From the tracker" });
    await expect(facts).toContainText("Tasks done: 0 of 1");
    await expect(facts).toContainText("Milestones hit: 0");
    await expect(facts).toContainText("Suggested % complete: 0%");
    // Nothing earlier to carry over.
    await expect(card(page, M1)).toContainText("the rest starts blank");
    await expect(
      card(page, M1).getByRole("button", { name: `Start ${name(M1)} status` }),
    ).toBeVisible();
  });

  test("Start pre-fills the month from the tracker and last month", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=status");
    await card(page, M)
      .getByRole("button", { name: `Start ${name(M)} status` })
      .click();
    await expect(page.getByText("Status started")).toBeVisible();
    const c = card(page, M);
    await expect(c.locator(".pt-pill")).toHaveText("Draft");
    await expect(c.getByRole("spinbutton", { name: "% complete" })).toHaveValue(
      "25",
    );
    await expect(
      c.getByRole("textbox", { name: "Issues / blockers" }),
    ).toHaveValue("Content audit is overdue");
    await expect(c.getByRole("textbox", { name: "Next steps" })).toHaveValue(
      "Finish the home page build",
    );
    await expect(c.getByRole("textbox", { name: "Key update" })).toHaveValue(
      "",
    );
    await expect(
      c.getByRole("textbox", { name: "Progress this month" }),
    ).toHaveValue("");
    await expect(
      c.getByRole("radiogroup", { name: "RAG" }).getByRole("radio", {
        checked: true,
      }),
    ).toHaveCount(0);
    await expect(c.getByRole("button", { name: /^Start/ })).toHaveCount(0);
    const mine = (await stored(page)).filter(
      (s) => s.ProjectId === 1 && s.Month === M,
    );
    expect(mine).toHaveLength(1);
    expect(mine[0]!.Title).toBe(`Intranet refresh — ${M}`);
    expect(mine[0]!.State).toBe("Draft");
  });

  test("a status started elsewhere meanwhile is not started twice", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=status");
    await expect(
      card(page, M).getByRole("button", { name: `Start ${name(M)} status` }),
    ).toBeVisible();
    await seedStatus(page, {
      Title: `Intranet refresh — ${M}`,
      Month: M,
      State: "Draft",
      KeyUpdate: "Written elsewhere",
      ProjectId: 1,
    });
    await card(page, M)
      .getByRole("button", { name: `Start ${name(M)} status` })
      .click();
    await expect(
      page.getByText(`${name(M)} already has a status`),
    ).toBeVisible();
    await expect(
      card(page, M).getByRole("textbox", { name: "Key update" }),
    ).toHaveValue("Written elsewhere");
    expect(
      (await stored(page)).filter((s) => s.ProjectId === 1 && s.Month === M),
    ).toHaveLength(1);
  });

  test("a Start that fails leaves nothing behind, and can be retried", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=status");
    await flip(page, "failInserts");
    const start = card(page, M).getByRole("button", {
      name: `Start ${name(M)} status`,
    });
    await start.click();
    await expect(page.getByText("Could not start the status")).toBeVisible();
    await expect(start).toBeVisible();
    expect(await pending(page)).toBe(false);
    expect(
      (await stored(page)).filter((s) => s.ProjectId === 1 && s.Month === M),
    ).toHaveLength(0);
    await flip(page, "failInserts", false);
    await start.click();
    await expect(page.getByText("Status started")).toBeVisible();
    await expect(card(page, M).locator(".pt-pill")).toHaveText("Draft");
  });
});
