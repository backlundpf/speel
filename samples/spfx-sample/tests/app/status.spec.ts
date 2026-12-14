import { test, expect, type Page } from "@playwright/test";
import { historyAdded, openApp, trackHistory } from "./harness";
import {
  addMonths,
  monthKey,
  monthName,
  monthShort,
} from "../../src/app/status/months";

// The fixture seeds its statuses relative to the current month, so the labels track the clock.
const L = "en-US";
const today = new Date();
const M = monthKey(today);
const M1 = addMonths(M, -1);
const M2 = addMonths(M, -2);
const name = (key: string) => monthName(key, today, L);

type Switch = "failUpdates" | "failInserts" | "failReadsIn" | "writeDelays";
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
    // Each openApp starts the fixture afresh, so each project is checked on its own.
    for (const id of [1, 2, 3]) {
      await openApp(page, `?project=${id}&tab=status`);
      await expect(card(page, M)).toBeVisible();
      await expect(
        page.locator('[data-feature="status.history"]'),
      ).toBeVisible();
      expect(await stored(page)).toHaveLength(4);
    }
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

test.describe("submitting a status", () => {
  const vendorStatus = async (page: Page) =>
    (await stored(page)).find((s) => s.ProjectId === 2 && s.Month === M)!;

  test("Submit asks for the RAG and key update; Save draft keeps it a draft", async ({
    page,
  }) => {
    await openApp(page, "?project=2&tab=status");
    const c = card(page, M);
    await c.getByRole("button", { name: "Submit" }).click();
    await expect(c.getByText("RAG is required.")).toBeVisible();
    await expect(c.getByText("Key update is required.")).toBeVisible();
    await expect(c.locator(".pt-pill")).toHaveText("Draft");
    expect((await vendorStatus(page)).State).toBe("Draft");
    // A blocked Submit never rides along with the next save.
    await c.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByText("Status saved")).toBeVisible();
    expect((await vendorStatus(page)).State).toBe("Draft");
    await expect(c.locator(".pt-pill")).toHaveText("Draft");
  });

  test("after a blocked Submit, filling in what it asked for submits", async ({
    page,
  }) => {
    await openApp(page, "?project=2&tab=status");
    const c = card(page, M);
    await c.getByRole("button", { name: "Submit" }).click();
    await expect(c.getByText("Key update is required.")).toBeVisible();
    // Enter in a field is not a way to submit: only the buttons save.
    const update = c.getByRole("textbox", { name: "Key update" });
    await update.fill("Contracts missing");
    await update.press("Enter");
    await c
      .getByRole("radiogroup", { name: "RAG" })
      .getByText("Green", { exact: true })
      .click();
    expect((await vendorStatus(page)).State).toBe("Draft");
    await c.getByRole("button", { name: "Submit" }).click();
    await expect(page.getByText("Status submitted")).toBeVisible();
    expect((await vendorStatus(page)).Rag).toBe("Green");
  });

  test("Submit, then Back to draft", async ({ page }) => {
    await openApp(page, "?project=2&tab=status");
    const c = card(page, M);
    await c
      .getByRole("radiogroup", { name: "RAG" })
      .getByText("Red", { exact: true })
      .click();
    await c
      .getByRole("textbox", { name: "Key update" })
      .fill("Contracts missing");
    await c.getByRole("button", { name: "Submit" }).click();
    await expect(page.getByText("Status submitted")).toBeVisible();
    await expect(c.locator(".pt-pill")).toHaveText("Submitted");
    await expect(
      c.getByRole("button", { name: "Save", exact: true }),
    ).toBeVisible();
    await expect(
      c.getByRole("button", { name: "Back to draft" }),
    ).toBeVisible();
    await expect(c.getByRole("button", { name: "Submit" })).toHaveCount(0);
    let s = await vendorStatus(page);
    expect(s.State).toBe("Submitted");
    expect(s.Rag).toBe("Red");
    expect(s.KeyUpdate).toBe("Contracts missing");

    await c.getByRole("button", { name: "Back to draft" }).click();
    await expect(page.getByText("Status back to draft")).toBeVisible();
    await expect(c.locator(".pt-pill")).toHaveText("Draft");
    s = await vendorStatus(page);
    expect(s.State).toBe("Draft");
    // The text stays: back to draft changes only the state.
    expect(s.KeyUpdate).toBe("Contracts missing");
    await expect(c.getByRole("textbox", { name: "Key update" })).toHaveValue(
      "Contracts missing",
    );
  });

  test("Save on a submitted status keeps it submitted", async ({ page }) => {
    await openApp(page, "?project=1&tab=status");
    const c = card(page, M1);
    await c
      .getByRole("textbox", { name: "Key update" })
      .fill("Build under way; content still late");
    await c.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Status saved")).toBeVisible();
    const s = (await stored(page)).find(
      (x) => x.ProjectId === 1 && x.Month === M1,
    )!;
    expect(s.State).toBe("Submitted");
    expect(s.KeyUpdate).toBe("Build under way; content still late");
  });

  test("a Submit that fails keeps the draft, the typing, and nothing pending", async ({
    page,
  }) => {
    await openApp(page, "?project=2&tab=status");
    const c = card(page, M);
    await c
      .getByRole("radiogroup", { name: "RAG" })
      .getByText("Yellow", { exact: true })
      .click();
    await c.getByRole("textbox", { name: "Key update" }).fill("Typed here");
    await flip(page, "failUpdates");
    await c.getByRole("button", { name: "Submit" }).click();
    await expect(c.getByText("Simulated network failure")).toBeVisible();
    await expect(c.locator(".pt-pill")).toHaveText("Draft");
    // Health doesn't move: the header still reads the schedule.
    await expect(
      page.locator('[data-feature="workspace.header"] .pt-health'),
    ).toContainText("Late");
    await expect(c.getByRole("textbox", { name: "Key update" })).toHaveValue(
      "Typed here",
    );
    expect(await pending(page)).toBe(false);
    expect((await vendorStatus(page)).State).toBe("Draft");
    await flip(page, "failUpdates", false);
    await c.getByRole("button", { name: "Submit" }).click();
    await expect(page.getByText("Status submitted")).toBeVisible();
    await expect(c.locator(".pt-pill")).toHaveText("Submitted");
  });

  test("a Back to draft that fails keeps it submitted, and can be retried", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=status");
    const c = card(page, M1);
    await flip(page, "failUpdates");
    await c.getByRole("button", { name: "Back to draft" }).click();
    await expect(c.getByText("Simulated network failure")).toBeVisible();
    await expect(c.locator(".pt-pill")).toHaveText("Submitted");
    expect(await pending(page)).toBe(false);
    await expect(
      page.locator('[data-feature="workspace.header"] .pt-rag'),
    ).toContainText("Yellow");
    await flip(page, "failUpdates", false);
    await c.getByRole("button", { name: "Back to draft" }).click();
    await expect(page.getByText("Status back to draft")).toBeVisible();
    await expect(c.locator(".pt-pill")).toHaveText("Draft");
  });

  test("while a save runs, the buttons wait", async ({ page }) => {
    await openApp(page, "?project=2&tab=status");
    const c = card(page, M);
    await c.getByRole("textbox", { name: "Key update" }).fill("Slow save");
    await flip(page, "writeDelays", [800]);
    await c.getByRole("button", { name: "Save draft" }).click();
    await expect(c.getByRole("button", { name: "Submit" })).toBeDisabled();
    await expect(c.getByRole("button", { name: "Save draft" })).toBeDisabled();
    await expect(page.getByText("Status saved")).toBeVisible();
    await expect(c.getByRole("button", { name: "Submit" })).toBeEnabled();
  });

  test("focus stays in the card after a save, and after Start", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=status");
    const inCard = (key: string) =>
      card(page, key).evaluate((el) => el.contains(document.activeElement));
    await card(page, M)
      .getByRole("button", { name: `Start ${name(M)} status` })
      .click();
    await expect(page.getByText("Status started")).toBeVisible();
    await expect.poll(() => inCard(M)).toBe(true);
    await card(page, M1).getByRole("button", { name: "Back to draft" }).click();
    await expect(page.getByText("Status back to draft")).toBeVisible();
    await expect.poll(() => inCard(M1)).toBe(true);
  });

  test("a locked month is shown, not edited", async ({ page }) => {
    await openApp(page, "?project=3&tab=status");
    const c = card(page, M1);
    await expect(c.locator(".pt-pill")).toHaveText("Locked");
    await expect(c).toContainText("Locked — this month's report is final.");
    await expect(c).toContainText("Archive closed out");
    await expect(c.getByRole("textbox")).toHaveCount(0);
    await expect(c.getByRole("radio")).toHaveCount(0);
    await expect(c.getByRole("button")).toHaveCount(0);
  });
});

test.describe("past months", () => {
  const history = (page: Page) =>
    page.locator('[data-feature="status.history"]');

  test("list the months no longer open, read-only in a panel", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=status");
    await expect(
      history(page).getByRole("heading", { name: "Past months" }),
    ).toBeVisible();
    const rows = history(page).getByRole("row");
    // A header row and one month: last month is still open, so it is a card, not a row.
    await expect(rows).toHaveCount(2);
    const row = rows.nth(1);
    await expect(row).toContainText(name(M2));
    await expect(row.locator(".pt-rag")).toContainText("Green");
    await expect(row.locator(".pt-rag [data-icon-name]")).toHaveCount(1);
    await expect(row).toContainText("20");
    await expect(row).toContainText("Wireframes signed off");
    await expect(row).toContainText("Submitted");

    await row.getByText(name(M2), { exact: true }).click();
    const panel = page.locator(".ms-Panel-main");
    await expect(panel).toContainText(`${name(M2)} status`);
    await expect(panel).toContainText("Content owners not named");
    await expect(panel.getByRole("button", { name: "Edit" })).toHaveCount(0);
    await expect(panel.getByRole("textbox")).toHaveCount(0);
  });

  test("a project with none says so", async ({ page }) => {
    await openApp(page, "?project=2&tab=status");
    await expect(history(page)).toContainText("No earlier months yet.");
  });

  test("a finalised month closes: its status moves to Past months", async ({
    page,
  }) => {
    await openApp(page, "?project=1");
    // Finalised elsewhere: the tab reads the finalised months when it opens.
    await page.evaluate(
      (Month) =>
        (
          window as unknown as {
            __provider: { seedRow: (list: object, row: object) => number };
          }
        ).__provider.seedRow(
          { kind: "title", value: "MonthlyReports" },
          { Title: `Report ${Month}`, Month, State: "Finalised" },
        ),
      M1,
    );
    await page
      .getByRole("tablist", { name: "Project sections" })
      .getByRole("tab", { name: "Status" })
      .click();
    const stack = page.locator('[data-feature="status.month"]');
    await expect(stack.locator(".pt-card-title")).toHaveText([
      `${name(M)} status`,
    ]);
    const rows = history(page).getByRole("row");
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(1)).toContainText(name(M1));
    await expect(rows.nth(2)).toContainText(name(M2));
  });
});

test.describe("health follows what is submitted", () => {
  const header = (page: Page) =>
    page.locator('[data-feature="workspace.header"]');

  test("submitting moves the header's health; back to draft moves it back", async ({
    page,
  }) => {
    await openApp(page, "?project=2&tab=status");
    await expect(header(page).locator(".pt-health")).toContainText("Late");
    const c = card(page, M);
    await c
      .getByRole("radiogroup", { name: "RAG" })
      .getByText("Red", { exact: true })
      .click();
    await c.getByRole("textbox", { name: "Key update" }).fill("Late again");
    await c.getByRole("button", { name: "Submit" }).click();
    await expect(page.getByText("Status submitted")).toBeVisible();
    await expect(header(page).locator(".pt-rag")).toContainText(
      `Red · ${monthShort(M, today, L)}`,
    );
    await c.getByRole("button", { name: "Back to draft" }).click();
    await expect(page.getByText("Status back to draft")).toBeVisible();
    await expect(header(page).locator(".pt-health")).toContainText("Late");
    await expect(header(page).locator(".pt-rag")).toHaveCount(0);
  });
});

test.describe("when something cannot load", () => {
  test("statuses that cannot load say so, with a retry, instead of offering Start", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=status&failReadsIn=ProjectStatuses");
    await expect(
      page.getByText("Could not load statuses").first(),
    ).toBeVisible();
    const tab = page.getByRole("tabpanel");
    await expect(tab.getByRole("button", { name: /^Start/ })).toHaveCount(0);
    await expect(tab).not.toContainText("No earlier months yet.");
    // Retry once the list reads again.
    await flip(page, "failReadsIn", null);
    await tab.getByRole("button", { name: "Retry" }).click();
    await expect(card(page, M1).locator(".pt-pill")).toHaveText("Submitted");
  });

  test("the Overview does not claim nothing was submitted", async ({
    page,
  }) => {
    await openApp(page, "?project=1&failReadsIn=ProjectStatuses");
    const latest = page
      .getByRole("tabpanel")
      .getByRole("group", { name: "Latest status", exact: true });
    await expect(latest).toContainText("Could not load statuses.");
    await expect(latest).not.toContainText("No status submitted yet.");
  });

  test("tasks that cannot load leave Start working, with nothing suggested", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=status&failReadsIn=Tasks");
    const c = card(page, M);
    await expect(c).toContainText("Could not load tasks.");
    await c.getByRole("button", { name: `Start ${name(M)} status` }).click();
    await expect(page.getByText("Status started")).toBeVisible();
    await expect(c.getByRole("spinbutton", { name: "% complete" })).toHaveValue(
      "",
    );
  });

  test("two statuses for one month: the first made shows, with a warning", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=status");
    await expect(card(page, M1).locator(".pt-pill")).toHaveText("Submitted");
    await seedStatus(page, {
      Title: `Intranet refresh — ${M1}`,
      Month: M1,
      State: "Draft",
      KeyUpdate: "A second one",
      ProjectId: 1,
    });
    // A Start elsewhere re-reads the statuses.
    await card(page, M)
      .getByRole("button", { name: `Start ${name(M)} status` })
      .click();
    await expect(page.getByText("Status started")).toBeVisible();
    await expect(card(page, M1)).toContainText("has 2 statuses");
    await expect(
      card(page, M1).getByRole("textbox", { name: "Key update" }),
    ).toHaveValue("Build under way; content is late");
  });
});
