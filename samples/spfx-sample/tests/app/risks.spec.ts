import { test, expect, type Locator, type Page } from "@playwright/test";
import { historyAdded, openApp, trackHistory } from "./harness";

const table = (page: Page) => page.locator('[data-feature="risks.table"]');
const rowOf = (page: Page, text: string) =>
  table(page).getByRole("row").filter({ hasText: text });
/** The risk IDs the table shows, top to bottom. */
const ids = async (page: Page): Promise<string[]> =>
  (await table(page).getByRole("row").allInnerTexts())
    .map((t) => /R-\d+/.exec(t)?.[0])
    .filter((t): t is string => !!t);

type Switch =
  "failDeletes" | "failUpdates" | "failInserts" | "failDeletesIn" | "readsFail";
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
/** Mitigations still stored for a risk. */
const mitigationsOf = (page: Page, riskId: number) =>
  page.evaluate(async (id) => {
    const ctx = (
      window as unknown as {
        __ctx: {
          mitigations: {
            toArrayAsync(): Promise<{ RiskId: number | null }[]>;
          };
        };
      }
    ).__ctx;
    const rows = await ctx.mitigations.toArrayAsync();
    return rows.filter((m) => m.RiskId === id).length;
  }, riskId);
/** Picks a radio choice inside a form field group. */
const choose = async (scope: Locator, field: string, option: string) =>
  scope
    .getByRole("radiogroup", { name: field })
    .getByText(option, { exact: true })
    .click();

/** Adds a row to a list behind the app's back, as an edit outside it would. */
const seedRow = (page: Page, list: string, row: Record<string, unknown>) =>
  page.evaluate(
    ([l, r]) =>
      (
        window as unknown as {
          __provider: { seedRow: (list: object, row: object) => number };
        }
      ).__provider.seedRow({ kind: "title", value: l }, r),
    [list, row] as const,
  );

test.describe("workspace Risks tab", () => {
  test("sits between Milestones and Files", async ({ page }) => {
    await openApp(page, "?project=1&tab=risks");
    const tabs = page
      .getByRole("tablist", { name: "Project sections" })
      .getByRole("tab");
    await expect(tabs).toHaveText([
      "Overview",
      "Tasks",
      "Milestones",
      "Risks",
      "Files",
      "Status",
    ]);
    await expect(
      page.getByRole("tab", { name: "Risks", selected: true }),
    ).toBeVisible();
  });

  test("lists the open risks, highest rated first", async ({ page }) => {
    await openApp(page, "?project=1&tab=risks");
    await expect(rowOf(page, "Vendor delays")).toHaveCount(1);
    expect(await ids(page)).toEqual(["R-01", "R-02"]);
    await expect(rowOf(page, "Vendor delays")).toContainText("Avery Park");
    const rating = rowOf(page, "Vendor delays").locator(".pt-rating");
    await expect(rating).toContainText("High");
    await expect(rating.locator("[data-icon-name]")).toHaveCount(1);
  });

  test("All shows closed risks too, without a Back step", async ({ page }) => {
    await trackHistory(page);
    await openApp(page, "?project=1&tab=risks");
    await expect(rowOf(page, "Vendor delays")).toHaveCount(1);
    await table(page).getByRole("button", { name: "All" }).click();
    await expect(page).toHaveURL(/risks=all/);
    await expect(rowOf(page, "Budget overrun")).toHaveCount(1);
    expect(await ids(page)).toEqual(["R-01", "R-03", "R-02"]);
    await expect(rowOf(page, "Budget overrun")).toContainText("Closed");
    expect(await historyAdded(page)).toBe(0);
  });

  test("a risk's mitigations are counted, overdue ones flagged", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=risks");
    const row = rowOf(page, "Vendor delays");
    await expect(row).toContainText("2");
    await expect(row.locator('.pt-health[data-health="late"]')).toContainText(
      "1 overdue",
    );
    await expect(
      rowOf(page, "Content not ready").locator(".pt-health"),
    ).toHaveCount(0);
  });

  test("New risk adds a rated risk with the next ID", async ({ page }) => {
    await openApp(page, "?project=1&tab=risks");
    await page.getByRole("button", { name: "New risk" }).click();
    const form = page.getByRole("dialog", { name: "New risk" });
    await form.getByRole("textbox", { name: "Title" }).fill("Launch slips");
    await choose(form, "Likelihood", "High");
    await choose(form, "Impact", "Medium");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Risk created")).toBeVisible();
    const row = rowOf(page, "Launch slips");
    await expect(row).toContainText("R-06");
    await expect(row.locator(".pt-rating")).toContainText("High");
  });

  test("editing a risk saves it", async ({ page }) => {
    await openApp(page, "?project=1&tab=risks");
    await rowOf(page, "Content not ready")
      .getByRole("button", { name: "Edit" })
      .click();
    const form = page.locator(".ms-Panel-main");
    await form.getByRole("textbox", { name: "Title" }).fill("Content late");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Risk saved")).toBeVisible();
    await expect(rowOf(page, "Content late")).toHaveCount(1);
  });

  test("deleting a risk asks, and takes its mitigations", async ({ page }) => {
    await openApp(page, "?project=1&tab=risks");
    await rowOf(page, "Vendor delays")
      .getByRole("button", { name: "Delete" })
      .click();
    const ask = page.getByRole("dialog", { name: "Delete risk?" });
    await expect(ask).toContainText("R-01");
    await ask.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByText("Risk deleted")).toBeVisible();
    await expect(rowOf(page, "Vendor delays")).toHaveCount(0);
    expect(await mitigationsOf(page, 1)).toBe(0);
  });

  test("a risk whose mitigation cannot be deleted is kept", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=risks");
    await flip(page, "failDeletesIn", "Mitigations");
    await rowOf(page, "Vendor delays")
      .getByRole("button", { name: "Delete" })
      .click();
    await page
      .getByRole("dialog", { name: "Delete risk?" })
      .getByRole("button", { name: "Delete", exact: true })
      .click();
    await expect(page.getByText("Delete failed")).toBeVisible();
    await expect(rowOf(page, "Vendor delays")).toHaveCount(1);
    expect(await pending(page)).toBe(false);
  });

  test("a risk whose delete fails after its mitigations went shows them gone", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=risks");
    await flip(page, "failDeletesIn", "Risks");
    await rowOf(page, "Vendor delays")
      .getByRole("button", { name: "Delete" })
      .click();
    await page
      .getByRole("dialog", { name: "Delete risk?" })
      .getByRole("button", { name: "Delete", exact: true })
      .click();
    await expect(page.getByText("Delete failed")).toBeVisible();
    // The mitigations were deleted first; the list says so rather than showing them.
    await expect(
      rowOf(page, "Vendor delays").locator(".pt-health"),
    ).toHaveCount(0);
    expect(await mitigationsOf(page, 1)).toBe(0);
  });

  test("a load that fails says so, rather than that there are none", async ({
    page,
  }) => {
    await openApp(page, "?project=1");
    await expect(
      page.getByRole("heading", { name: "Intranet refresh", level: 2 }),
    ).toBeVisible();
    await flip(page, "readsFail");
    await page.getByRole("tab", { name: "Risks" }).click();
    await expect(table(page).getByText("Could not load risks.")).toBeVisible();
    await expect(table(page).getByText(/^No open risks/)).toHaveCount(0);
  });
});

test.describe("risk panel", () => {
  const panel = (page: Page) => page.locator(".ms-Panel-main");
  const open = async (page: Page, title: string) => {
    await table(page).getByRole("button", { name: title }).click();
    await expect(
      panel(page).locator('[data-feature="risk.panel"]'),
    ).toBeVisible();
  };

  test("a risk's title opens it beside the register", async ({ page }) => {
    await openApp(page, "?project=1&tab=risks");
    await open(page, "Vendor delays");
    await expect(panel(page)).toContainText("R-01 · Vendor delays");
    await expect(panel(page).locator(".pt-rating")).toContainText("High");
    await expect(panel(page).locator(".pt-pill").first()).toHaveText("Open");
  });

  test("Edit changes the risk, and its rating follows", async ({ page }) => {
    await openApp(page, "?project=1&tab=risks");
    await open(page, "Vendor delays");
    await panel(page)
      .getByRole("button", { name: "Edit", exact: true })
      .click();
    await choose(panel(page), "Impact", "Low");
    await panel(page).getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Risk saved")).toBeVisible();
    await expect(panel(page).locator(".pt-rating")).toContainText("Medium");
    await expect(
      rowOf(page, "Vendor delays").locator(".pt-rating"),
    ).toContainText("Medium");
  });

  test("Close asks for the closed date, then the risk leaves the Open view", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=risks");
    await open(page, "Content not ready");
    await panel(page).getByRole("button", { name: "Close risk" }).click();
    const form = page.getByRole("dialog", { name: "Close R-02" });
    // Pre-filled with today, and required (the field's name carries the required mark).
    const date = form.getByRole("combobox", { name: /^Closed date/ });
    await expect(date).toContainText(String(new Date().getFullYear()));
    await expect(date).toHaveAccessibleName("Closed date *");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Risk closed")).toBeVisible();
    await expect(panel(page).locator(".pt-pill").first()).toHaveText("Closed");
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await expect(rowOf(page, "Content not ready")).toHaveCount(0);
  });

  test("a Close that fails leaves the risk open, with nothing pending", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=risks");
    await open(page, "Content not ready");
    await flip(page, "failUpdates");
    await panel(page).getByRole("button", { name: "Close risk" }).click();
    const form = page.getByRole("dialog", { name: "Close R-02" });
    await form.getByRole("button", { name: "Save" }).click();
    await expect(form.getByRole("alert").first()).toBeVisible();
    await form.getByRole("button", { name: "Cancel" }).click();
    await expect(form).toHaveCount(0);
    await expect(panel(page).locator(".pt-pill").first()).toHaveText("Open");
    expect(await pending(page)).toBe(false);
  });

  test("the panel's content fits it: head actions and the mitigations table stay inside", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openApp(page, "?project=1&tab=risks");
    await open(page, "Vendor delays");
    await expect(
      panel(page).getByRole("region", { name: "Mitigations" }),
    ).toContainText("Weekly vendor check-in");
    const right = async (l: Locator) =>
      (await l.boundingBox())!.x + (await l.boundingBox())!.width;
    const edge = await right(panel(page));
    expect(
      await right(
        panel(page).getByRole("button", { name: "More risk actions" }),
      ),
    ).toBeLessThanOrEqual(edge);
    const overflow = await panel(page).evaluate(
      (p) =>
        Math.max(
          ...[...p.querySelectorAll("*")].map(
            (e) => e.getBoundingClientRect().right,
          ),
        ) - p.getBoundingClientRect().right,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("Cancel on the Close form closes it, and the risk stays open", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=risks");
    await open(page, "Content not ready");
    const closeRisk = panel(page).getByRole("button", { name: "Close risk" });
    await closeRisk.click();
    const form = page.getByRole("dialog", { name: "Close R-02" });
    await expect(form).toBeAttached();
    await form.getByRole("button", { name: "Cancel" }).click();
    // Not a read-only "Closed date" view of a risk that was never closed.
    await expect(form).toHaveCount(0);
    await expect(panel(page).locator(".pt-pill").first()).toHaveText("Open");
    await expect(closeRisk).toBeFocused();
    expect(await pending(page)).toBe(false);
  });

  test("Close also asks for what the risk is missing, so it can be closed", async ({
    page,
  }) => {
    await openApp(page, "?project=2");
    await expect(
      page.getByRole("heading", { name: "Vendor audit", level: 2 }),
    ).toBeVisible();
    // Edited outside the app: no levels.
    await seedRow(page, "Risks", {
      Title: "No levels",
      IsOpen: true,
      ProjectId: 2,
    });
    await page.getByRole("tab", { name: "Risks" }).click();
    await open(page, "No levels");
    await panel(page).getByRole("button", { name: "Close risk" }).click();
    const form = page.getByRole("dialog", { name: /^Close R-/ });
    await choose(form, "Likelihood", "Low");
    await choose(form, "Impact", "Low");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Risk closed")).toBeVisible();
    await expect(panel(page).locator(".pt-pill").first()).toHaveText("Closed");
    await expect(panel(page).locator(".pt-rating")).toContainText("Low");
  });

  test("Reopen opens a closed risk and clears its closed date", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=risks&risks=all");
    await open(page, "Budget overrun");
    await expect(panel(page)).toContainText("Closed date");
    await panel(page).getByRole("button", { name: "Reopen" }).click();
    await expect(page.getByText("Risk reopened")).toBeVisible();
    await expect(panel(page).locator(".pt-pill").first()).toHaveText("Open");
    await expect(panel(page)).not.toContainText("Closed date");
    await expect(rowOf(page, "Budget overrun")).toContainText("Open");
  });

  test("a Reopen that fails says so and leaves the risk closed", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=risks&risks=all");
    await open(page, "Budget overrun");
    await flip(page, "failUpdates");
    await panel(page).getByRole("button", { name: "Reopen" }).click();
    await expect(page.getByText("Could not reopen the risk")).toBeVisible();
    await expect(panel(page).locator(".pt-pill").first()).toHaveText("Closed");
    expect(await pending(page)).toBe(false);
  });

  test("More › Delete risk deletes it and closes the panel", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=risks");
    await open(page, "Content not ready");
    await panel(page)
      .getByRole("button", { name: "More risk actions" })
      .click();
    await page.getByRole("menuitem", { name: "Delete risk" }).click();
    await page
      .getByRole("dialog", { name: "Delete risk?" })
      .getByRole("button", { name: "Delete", exact: true })
      .click();
    await expect(page.getByText("Risk deleted")).toBeVisible();
    await expect(panel(page)).toHaveCount(0);
    await expect(rowOf(page, "Content not ready")).toHaveCount(0);
  });
});

test.describe("mitigations", () => {
  const panel = (page: Page) => page.locator(".ms-Panel-main");
  const section = (page: Page) =>
    panel(page).getByRole("region", { name: "Mitigations" });
  const mRow = (page: Page, text: string) =>
    section(page).getByRole("row").filter({ hasText: text });
  const open = async (page: Page, title: string) => {
    await table(page).getByRole("button", { name: title }).click();
    await expect(section(page)).toBeVisible();
  };
  /** Whether focus is inside `scope`. */
  const focusIn = (scope: Locator) =>
    scope.evaluate((el) => el.contains(document.activeElement));

  test("a risk's mitigations are listed, overdue ones flagged", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=risks");
    await open(page, "Vendor delays");
    await expect(mRow(page, "Weekly vendor check-in")).toContainText("Overdue");
    await expect(mRow(page, "Weekly vendor check-in")).toContainText(
      "Avery Park",
    );
    await expect(
      mRow(page, "Penalty clause in the contract"),
    ).not.toContainText("Overdue");
  });

  test("Add mitigation takes a written-in strategy, and the risk's count follows", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=risks");
    await open(page, "Content not ready");
    await section(page).getByRole("button", { name: "Add mitigation" }).click();
    const form = page.getByRole("dialog", { name: "New mitigation for R-02" });
    await expect(form).toBeAttached();
    // The modal takes focus: its first field, not the panel behind it.
    await expect.poll(() => focusIn(form)).toBe(true);
    await choose(form, "Strategy", "Other");
    await form
      .getByRole("radiogroup", { name: "Strategy" })
      .getByRole("textbox")
      .fill("Run a pilot");
    await form
      .getByRole("textbox", { name: "Action plan" })
      .fill("Pilot with one team");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Mitigation added")).toBeVisible();
    await expect(mRow(page, "Run a pilot")).toHaveCount(1);
    // Back on the control that opened the form, in the panel, which stayed open.
    await expect(
      section(page).getByRole("button", { name: "Add mitigation" }),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await expect(rowOf(page, "Content not ready")).toContainText("2");
  });

  for (const [skin, query] of [
    ["Fluent", ""],
    ["shadcn", "&showcase=1&skin=shadcn"],
  ] as const)
    test(`Escape and Cancel close only the form, and focus goes back (${skin})`, async ({
      page,
    }) => {
      await openApp(page, `?project=1&tab=risks${query}`);
      await table(page)
        .getByRole("button", { name: "Content not ready" })
        .click();
      // Page-wide: each skin draws its own panel.
      const mitigations = page.getByRole("region", { name: "Mitigations" });
      await expect(mitigations).toBeVisible();
      const add = mitigations.getByRole("button", { name: "Add mitigation" });
      const form = page.getByRole("dialog", {
        name: "New mitigation for R-02",
      });

      await add.click();
      await expect.poll(() => focusIn(form)).toBe(true);
      await page.keyboard.press("Escape");
      await expect(form).toHaveCount(0);
      await expect(mitigations).toBeVisible();
      await expect(add).toBeFocused();

      await add.click();
      await expect.poll(() => focusIn(form)).toBe(true);
      await form.getByRole("button", { name: "Cancel" }).click();
      await expect(form).toHaveCount(0);
      await expect(mitigations).toBeVisible();
      await expect(add).toBeFocused();
    });

  test("editing a mitigation saves it and returns focus to its row", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=risks");
    await open(page, "Vendor delays");
    const edit = mRow(page, "Penalty clause in the contract").getByRole(
      "button",
      { name: "Edit mitigation: Transfer" },
    );
    await edit.click();
    const form = page.getByRole("dialog", { name: /^Edit: / });
    await expect.poll(() => focusIn(form)).toBe(true);
    await form.getByRole("combobox", { name: "Status" }).click();
    await page.getByRole("option", { name: "Done" }).click();
    await form.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Mitigation saved")).toBeVisible();
    await expect(mRow(page, "Penalty clause in the contract")).toContainText(
      "Done",
    );
    await expect(edit).toBeFocused();
  });

  test("Cancel on an edit leaves the mitigation as it was, and focus returns to its row", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=risks");
    await open(page, "Vendor delays");
    const edit = mRow(page, "Penalty clause in the contract").getByRole(
      "button",
      { name: "Edit mitigation: Transfer" },
    );
    await edit.click();
    const form = page.getByRole("dialog", { name: /^Edit: / });
    await expect.poll(() => focusIn(form)).toBe(true);
    await form.getByRole("combobox", { name: "Status" }).click();
    await page.getByRole("option", { name: "Done" }).click();
    // An edit surface's Cancel reverts to its view (the library's edit-in-place); Close ends it.
    await form.getByRole("button", { name: "Cancel" }).click();
    await form
      .getByRole("button", { name: "Close", exact: true })
      .last()
      .click();
    await expect(form).toHaveCount(0);
    await expect(section(page)).toBeVisible();
    await expect(edit).toBeFocused();
    await expect(mRow(page, "Penalty clause in the contract")).toContainText(
      "Not started",
    );
    expect(await pending(page)).toBe(false);
  });

  test("deleting a mitigation removes it, and its overdue flag", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=risks");
    await open(page, "Vendor delays");
    await mRow(page, "Weekly vendor check-in")
      .getByRole("button", { name: "Delete mitigation: Reduce" })
      .click();
    await page
      .getByRole("dialog", { name: "Delete mitigation?" })
      .getByRole("button", { name: "Delete", exact: true })
      .click();
    await expect(page.getByText("Mitigation deleted")).toBeVisible();
    await expect(mRow(page, "Weekly vendor check-in")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(panel(page)).toHaveCount(0);
    await expect(
      rowOf(page, "Vendor delays").locator(".pt-health"),
    ).toHaveCount(0);
  });
});
