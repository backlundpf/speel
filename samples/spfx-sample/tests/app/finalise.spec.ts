import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./harness";
import { addMonths, monthKey, monthName } from "../../src/app/status/months";

// The fixture: Intranet refresh (1) submitted M-2 and M-1 (status 2 is M-1), Vendor audit (2)
// has an M draft, the Complete Legacy archive's M-1 is Locked (status 4), and a Finalised M-3
// report. Avery (7) is the current user, in Report Managers.
const L = "en-US";
const today = new Date();
const M = monthKey(today);
const M1 = addMonths(M, -1);
const M3 = addMonths(M, -3);
const M4 = addMonths(M, -4);
const name = (key: string) => monthName(key, today, L);

type W = Record<string, never>;
type Stored = {
  reports: {
    Id: number;
    Month: string | null;
    State: string | null;
    FinalisedById: number | null;
  }[];
  entries: { ReportId: number | null; Title: string | null }[];
  statuses: { Id: number; State: string | null; Month: string | null }[];
};
/** What is stored, read fresh (no tracking): reports, their project rows, and statuses. */
const stored = (page: Page): Promise<Stored> =>
  page.evaluate(async () => {
    const ctx = (window as unknown as { __ctx: W }).__ctx as unknown as Record<
      string,
      { asNoTracking(): { toArrayAsync(): Promise<unknown[]> } }
    >;
    const read = (set: string) => ctx[set]!.asNoTracking().toArrayAsync();
    return {
      reports: await read("reports"),
      entries: await read("reportProjects"),
      statuses: await read("statuses"),
    } as never;
  });
const reportsFor = async (page: Page, month: string) =>
  (await stored(page)).reports.filter((r) => r.Month === month);
const entriesFor = async (page: Page, month: string) => {
  const s = await stored(page);
  const ids = s.reports.filter((r) => r.Month === month).map((r) => r.Id);
  return s.entries.filter((e) => ids.includes(e.ReportId ?? -1));
};
const statusState = async (page: Page, id: number) =>
  (await stored(page)).statuses.find((s) => s.Id === id)?.State;

const flip = (page: Page, key: string, value: unknown = true) =>
  page.evaluate(
    ([k, v]) => {
      (window as unknown as { __provider: Record<string, unknown> }).__provider[
        k as string
      ] = v;
    },
    [key, value] as const,
  );
const seed = (page: Page, list: string, row: Record<string, unknown>) =>
  page.evaluate(
    ([l, r]) =>
      (
        window as unknown as {
          __provider: { seedRow: (list: object, row: object) => number };
        }
      ).__provider.seedRow({ kind: "title", value: l }, r),
    [list, row] as const,
  );
/** Whether the app's context holds unsaved changes, property edits included. */
const pending = (page: Page) =>
  page.evaluate(() => {
    const t = (
      window as unknown as {
        __ctx: {
          changeTracker: { detectChanges(): void; hasChanges(): boolean };
        };
      }
    ).__ctx.changeTracker;
    t.detectChanges();
    return t.hasChanges();
  });

const header = (page: Page) => page.locator('[data-feature="reports.month"]');
const pill = (page: Page) => header(page).locator(".pt-pill");
const button = (page: Page, text: string) =>
  header(page).getByRole("button", { name: text, exact: true });
const confirmDialog = (page: Page, key: string) =>
  page.getByRole("dialog", { name: `Finalise ${name(key)}?` });

async function pickMonth(page: Page, key: string): Promise<void> {
  await header(page).getByRole("combobox", { name: "Month" }).click();
  await page.getByRole("option", { name: name(key), exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`month=${key}`));
}

async function finalise(page: Page, key: string): Promise<void> {
  await button(page, "Finalise").click();
  await confirmDialog(page, key)
    .getByRole("button", { name: "Finalise" })
    .click();
}

test.describe("Finalise", () => {
  test("freezes the month and locks its submitted statuses, not its drafts", async ({
    page,
  }) => {
    await openApp(page, "?view=reports");
    const draft = await seed(page, "ProjectStatuses", {
      Title: `Vendor audit — ${M1}`,
      Month: M1,
      ProjectId: 2,
      State: "Draft",
    });
    // Choosing the month reads it fresh, the new draft included.
    await pickMonth(page, M1);
    await expect(pill(page)).toHaveText("Open");
    await button(page, "Finalise").click();
    const ask = confirmDialog(page, M1);
    await expect(ask).toContainText("Vendor audit");
    await ask.getByRole("button", { name: "Finalise" }).click();
    await expect(page.getByText(`${name(M1)} finalised`)).toBeVisible();
    await expect(pill(page)).toHaveText("Finalised");
    await expect(header(page)).toContainText("Finalised by Avery Park");

    const reports = await reportsFor(page, M1);
    expect(reports).toHaveLength(1);
    expect(reports[0]).toMatchObject({ State: "Finalised", FinalisedById: 7 });
    expect((await entriesFor(page, M1)).map((e) => e.Title).sort()).toEqual([
      "Intranet refresh",
      "Vendor audit",
    ]);
    expect(await statusState(page, 2)).toBe("Locked");
    expect(await statusState(page, draft)).toBe("Draft");
    expect(await statusState(page, 4)).toBe("Locked");
  });
});

test.describe("Finalise, frozen", () => {
  test("a finalised month does not change when the data does", async ({
    page,
  }) => {
    await openApp(page, `?view=reports&month=${M1}`);
    await finalise(page, M1);
    await expect(pill(page)).toHaveText("Finalised");
    // Rename Intranet refresh and close R-01, as someone else would.
    await page.evaluate(async () => {
      const ctx = (
        window as unknown as {
          __ctx: {
            projects: { findAsync(id: number): Promise<{ Title: string }> };
            risks: {
              findAsync(
                id: number,
              ): Promise<{ IsOpen: boolean; ClosedDate: Date }>;
            };
            saveChangesAsync(): Promise<unknown>;
          };
        }
      ).__ctx;
      (await ctx.projects.findAsync(1)).Title = "Intranet relaunch";
      const risk = await ctx.risks.findAsync(1);
      risk.IsOpen = false;
      risk.ClosedDate = new Date();
      await ctx.saveChangesAsync();
    });
    // Away and back remounts the screen (a page reload would reset the fixture).
    const nav = page.getByRole("navigation", { name: "Main" });
    await nav.getByRole("button", { name: "Projects" }).click();
    await nav.getByRole("button", { name: "Reports" }).click();
    await pickMonth(page, M1);
    const sections = page.locator('[data-feature="reports.sections"]');
    await expect(
      sections.getByRole("region", { name: "Project summaries" }),
    ).toContainText("Intranet refresh");
    await expect(
      sections
        .getByRole("region", { name: "Risk register" })
        .locator('[role="row"]', { hasText: "R-01" }),
    ).toContainText("Open");
  });
});

test.describe("Finalise, when it fails", () => {
  test("a failure half-way says so, leaves nothing pending, and can be finished", async ({
    page,
  }) => {
    await openApp(page, "?view=reports");
    await flip(page, "failWritesIn", "ReportProjects");
    await finalise(page, M);
    await expect(
      page.getByText("Finalise did not complete").first(),
    ).toBeVisible();
    await expect(pill(page)).toHaveText("Finalising");
    await expect(header(page)).toContainText(
      "Finalise did not complete. Nothing in this month is final yet.",
    );
    expect(await pending(page)).toBe(false);
    let reports = await reportsFor(page, M);
    expect(reports.map((r) => r.State)).toEqual(["Finalising"]);
    expect(await entriesFor(page, M)).toHaveLength(0);

    await flip(page, "failWritesIn", null);
    await button(page, "Finalise again").click();
    await confirmDialog(page, M)
      .getByRole("button", { name: "Finalise" })
      .click();
    await expect(pill(page)).toHaveText("Finalised");
    reports = await reportsFor(page, M);
    expect(reports.map((r) => r.State)).toEqual(["Finalised"]);
    expect(await entriesFor(page, M)).toHaveLength(2);
  });

  test("a save that half lands can be finished: every row once, every submitted status locked", async ({
    page,
  }) => {
    await openApp(page, `?view=reports&month=${M1}`);
    await flip(page, "failUpdatesIn", "ProjectStatuses");
    await finalise(page, M1);
    await expect(
      page.getByText("Finalise did not complete").first(),
    ).toBeVisible();
    await expect(pill(page)).toHaveText("Finalising");
    // The project rows landed; the locks did not.
    expect(await entriesFor(page, M1)).toHaveLength(2);
    expect(await statusState(page, 2)).toBe("Submitted");

    await flip(page, "failUpdatesIn", null);
    await button(page, "Finalise again").click();
    await confirmDialog(page, M1)
      .getByRole("button", { name: "Finalise" })
      .click();
    await expect(pill(page)).toHaveText("Finalised");
    expect(await entriesFor(page, M1)).toHaveLength(2);
    expect(await statusState(page, 2)).toBe("Locked");
    expect(await statusState(page, 4)).toBe("Locked");
  });

  test("a status submitted while finalising is neither frozen nor locked", async ({
    page,
  }) => {
    await openApp(page, "?view=reports");
    const late = await seed(page, "ProjectStatuses", {
      Title: `Vendor audit — ${M1}`,
      Month: M1,
      ProjectId: 2,
      State: "Draft",
    });
    await pickMonth(page, M1);
    await expect(pill(page)).toHaveText("Open");
    // Submitted by someone else after the pack was built, before it is stored.
    await page.evaluate((id) => {
      const p = (
        window as unknown as {
          __provider: {
            beforeWrite: (() => void) | null;
            seedItemFields(list: object, id: number, f: object): void;
          };
        }
      ).__provider;
      p.beforeWrite = () =>
        p.seedItemFields({ kind: "title", value: "ProjectStatuses" }, id, {
          State: "Submitted",
        });
    }, late);
    await finalise(page, M1);
    await expect(pill(page)).toHaveText("Finalised");
    const entry = (await entriesFor(page, M1)).find(
      (e) => e.Title === "Vendor audit",
    );
    expect(
      (entry as { Entry?: { Submitted?: boolean } } | undefined)?.Entry
        ?.Submitted,
    ).toBe(false);
    expect(await statusState(page, late)).toBe("Submitted");
  });

  test("Finalise waits for the month's submissions", async ({ page }) => {
    await openApp(
      page,
      `?view=reports&month=${M1}&failReadsIn=ProjectStatuses`,
    );
    await expect(page.getByText("Could not load the report.")).toBeVisible();
    await expect(button(page, "Finalise")).toBeDisabled();
  });

  test("a month finalised elsewhere meanwhile is not overwritten", async ({
    page,
  }) => {
    await openApp(page, `?view=reports&month=${M1}`);
    await expect(pill(page)).toHaveText("Open");
    await seed(page, "MonthlyReports", {
      Title: `Report ${M1}`,
      Month: M1,
      State: "Finalised",
    });
    await finalise(page, M1);
    await expect(
      page.getByText(`${name(M1)} is already finalised`),
    ).toBeVisible();
    expect(await entriesFor(page, M1)).toHaveLength(0);
    await expect(pill(page)).toHaveText("Finalised");
  });

  test("a month too big to store names the section and writes nothing", async ({
    page,
  }) => {
    await openApp(page, "?view=reports");
    await page.evaluate(() => {
      const p = (
        window as unknown as {
          __provider: { seedRow: (list: object, row: object) => number };
        }
      ).__provider;
      for (let i = 0; i < 300; i++)
        p.seedRow(
          { kind: "title", value: "Risks" },
          {
            Title: `Bulk risk ${i}`,
            Description: "x".repeat(250),
            Likelihood: "Low",
            Impact: "Low",
            IsOpen: true,
            ProjectId: 1,
          },
        );
    });
    const before = (await stored(page)).statuses;
    await finalise(page, M);
    await expect(
      page.getByText(/Risk register is too large to store/),
    ).toBeVisible();
    expect(await reportsFor(page, M)).toHaveLength(0);
    expect((await stored(page)).statuses).toEqual(before);
  });
});

test.describe("Finalise, who may", () => {
  test("someone not in Report Managers may not", async ({ page }) => {
    await openApp(page, "?view=reports&reportGroup=other");
    await expect(button(page, "Finalise")).toBeDisabled();
    await expect(header(page)).toContainText(
      "Only Report Managers can finalise.",
    );
  });

  test("with no Report Managers group, the screen says where to make one", async ({
    page,
  }) => {
    await openApp(page, "?view=reports&reportGroup=none");
    await expect(header(page)).toContainText(
      "There is no Report Managers group yet.",
    );
    await expect(button(page, "Finalise")).toBeDisabled();
  });

  test("without identity, it cannot be checked", async ({ page }) => {
    await openApp(page, "?view=reports&fixture=no-identity");
    await expect(button(page, "Finalise")).toBeDisabled();
    await expect(header(page)).toContainText(
      "This page cannot check who is a Report Manager.",
    );
  });

  test("an older month is preview only", async ({ page }) => {
    await openApp(page, `?view=reports&month=${M4}`);
    await expect(pill(page)).toHaveText("Not finalised");
    await expect(button(page, "Finalise")).toHaveCount(0);
    await expect(header(page)).toContainText("Preview only");
  });
});

const reopen = async (page: Page, key: string): Promise<void> => {
  await button(page, "Reopen").click();
  await page
    .getByRole("dialog", { name: `Reopen ${name(key)}?` })
    .getByRole("button", { name: "Reopen" })
    .click();
};
const sectionOf = (page: Page, title: string) =>
  page
    .locator('[data-feature="reports.sections"]')
    .getByRole("region", { name: title });

test.describe("Reopen", () => {
  test("a reopened month shows live data and can be finalised again", async ({
    page,
  }) => {
    await openApp(page, `?view=reports&month=${M3}`);
    await reopen(page, M3);
    await expect(page.getByText(`${name(M3)} reopened`)).toBeVisible();
    await expect(pill(page)).toHaveText("Reopened");
    const projects = sectionOf(page, "Project summaries");
    await expect(projects).toContainText("Intranet refresh");
    await expect(projects).toContainText("Vendor audit");
    await expect(projects).not.toContainText("Old intranet");
    await expect(
      projects.locator('[role="row"]', { hasText: "Vendor audit" }),
    ).toContainText("No status submitted");
    await expect(button(page, "Finalise")).toBeEnabled();
  });

  test("finalise, reopen, finalise again: the lock comes and goes, the rows are replaced", async ({
    page,
  }) => {
    await openApp(page, `?view=reports&month=${M1}`);
    await finalise(page, M1);
    await expect(pill(page)).toHaveText("Finalised");

    // The project's Status tab: last month is past now, and locked.
    const nav = page.getByRole("navigation", { name: "Main" });
    const statusTab = async () => {
      await nav.getByRole("button", { name: "Projects" }).click();
      await page
        .locator('[data-feature="portfolio.table"]')
        .getByRole("link", { name: "Intranet refresh" })
        .click();
      await page
        .getByRole("tablist", { name: "Project sections" })
        .getByRole("tab", { name: "Status" })
        .click();
    };
    await statusTab();
    const cards = page.locator('[data-feature="status.month"] .pt-card-title');
    await expect(cards).toHaveText([`${name(M)} status`]);
    const history = page.locator('[data-feature="status.history"]');
    const past = history.getByRole("row", { name: new RegExp(name(M1)) });
    await expect(past).toContainText("Locked");
    await past.getByText(name(M1), { exact: true }).click();
    await expect(
      page.locator(".ms-Panel-main").getByRole("textbox"),
    ).toHaveCount(0);
    await page.keyboard.press("Escape");

    await nav.getByRole("button", { name: "Reports" }).click();
    await pickMonth(page, M1);
    await reopen(page, M1);
    await expect(pill(page)).toHaveText("Reopened");
    expect(await statusState(page, 2)).toBe("Submitted");

    await statusTab();
    const card = page.getByRole("group", { name: `${name(M1)} status` });
    await expect(card.locator(".pt-pill")).toHaveText("Submitted");
    await expect(
      card.getByRole("button", { name: "Back to draft" }),
    ).toBeVisible();

    await nav.getByRole("button", { name: "Reports" }).click();
    await pickMonth(page, M1);
    await finalise(page, M1);
    await expect(pill(page)).toHaveText("Finalised");
    expect(await reportsFor(page, M1)).toHaveLength(1);
    expect(await entriesFor(page, M1)).toHaveLength(2);
  });

  test("a reopen that fails keeps the month final, with nothing pending", async ({
    page,
  }) => {
    await openApp(page, `?view=reports&month=${M3}`);
    await expect(pill(page)).toHaveText("Finalised");
    await flip(page, "failUpdates");
    await reopen(page, M3);
    await expect(page.getByText("Could not reopen the month")).toBeVisible();
    await expect(pill(page)).toHaveText("Finalised");
    expect(await pending(page)).toBe(false);
  });

  test("a reopen that half lands can be retried", async ({ page }) => {
    await openApp(page, `?view=reports&month=${M3}`);
    await expect(pill(page)).toHaveText("Finalised");
    const locked = await page.evaluate(async () => {
      const ctx = (
        window as unknown as {
          __provider: {
            seedRow(list: object, row: object): number;
          };
        }
      ).__provider;
      return ctx.seedRow(
        { kind: "title", value: "ProjectStatuses" },
        { Title: "Old intranet — locked", Month: null, State: "Locked" },
      );
    });
    await page.evaluate(
      ([id, month]) =>
        (
          window as unknown as {
            __provider: {
              seedItemFields(list: object, id: number, f: object): void;
            };
          }
        ).__provider.seedItemFields(
          { kind: "title", value: "ProjectStatuses" },
          id as number,
          { Month: month },
        ),
      [locked, M3] as const,
    );
    await flip(page, "failUpdatesIn", "ProjectStatuses");
    await reopen(page, M3);
    await expect(page.getByText("Could not reopen the month")).toBeVisible();
    // The month stays final, so Reopen is still there to finish the job.
    await expect(pill(page)).toHaveText("Finalised");
    await flip(page, "failUpdatesIn", null);
    await reopen(page, M3);
    await expect(pill(page)).toHaveText("Reopened");
    expect(await statusState(page, locked)).toBe("Submitted");
  });

  test("a refresh that fails after a reopen says so, and Retry catches up", async ({
    page,
  }) => {
    await openApp(page, `?view=reports&month=${M3}`);
    await expect(pill(page)).toHaveText("Finalised");
    await flip(page, "failReadsAfterWrite");
    await reopen(page, M3);
    await expect(page.getByText(`${name(M3)} reopened`)).toBeVisible();
    const note = page.getByText("Could not refresh the report.");
    await expect(note).toBeVisible();
    await flip(page, "failReadsAfterWrite", false);
    await flip(page, "readsFail", false);
    await page.getByRole("button", { name: "Retry" }).click();
    await expect(pill(page)).toHaveText("Reopened");
    await expect(note).toBeHidden();
  });

  test("someone not in Report Managers may not reopen", async ({ page }) => {
    await openApp(page, `?view=reports&month=${M3}&reportGroup=other`);
    await expect(button(page, "Reopen")).toBeDisabled();
    await expect(header(page)).toContainText(
      "Only Report Managers can finalise.",
    );
  });
});

test.describe("the Status tab after a finalise", () => {
  test("a status the app had already loaded reads Locked, not what it was", async ({
    page,
  }) => {
    // The tab loads (and the app keeps) Intranet refresh's statuses first.
    await openApp(page, "?project=1&tab=status");
    await expect(
      page
        .getByRole("group", { name: `${name(M1)} status` })
        .locator(".pt-pill"),
    ).toHaveText("Submitted");
    const nav = page.getByRole("navigation", { name: "Main" });
    await nav.getByRole("button", { name: "Reports" }).click();
    await pickMonth(page, M1);
    await finalise(page, M1);
    await expect(pill(page)).toHaveText("Finalised");
    await page.goBack(); // the month change replaced: one Back is the Status tab
    await expect(page).toHaveURL(/project=1&tab=status/);
    await expect(
      page
        .locator('[data-feature="status.history"]')
        .getByRole("row", { name: new RegExp(name(M1)) }),
    ).toContainText("Locked");
  });
});
