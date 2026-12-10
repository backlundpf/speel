import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./harness";
import { addMonths, monthKey, monthName } from "../../src/app/status/months";

// The fixture: statuses for M-2, M-1 and M, and a Finalised report for M-3 (by Avery Park).
const L = "en-US";
const today = new Date();
const M = monthKey(today);
const M3 = addMonths(M, -3);
const name = (key: string) => monthName(key, today, L);
/** A printed month carries its year, whatever year it is now. */
const printed = (key: string) => monthName(key, new Date(0), L);

const header = (page: Page) => page.locator('[data-feature="reports.month"]');
const printButton = (page: Page) =>
  header(page).getByRole("button", { name: "Print", exact: true });

/** Clicks Print and returns the window it opens, with its pack rendered. */
async function openPrint(page: Page): Promise<Page> {
  await expect(printButton(page)).toBeEnabled();
  const [popup] = await Promise.all([
    page.waitForEvent("popup"),
    printButton(page).click(),
  ]);
  await expect(popup.locator("h1")).toBeVisible();
  return popup;
}

test.describe("Print: the window", () => {
  test("a finalised month opens in its own window, titled for its file", async ({
    page,
  }) => {
    await openApp(page, `?view=reports&month=${M3}`);
    const popup = await openPrint(page);
    await expect(popup).toHaveTitle(`Report ${M3}`);
    await expect(popup.locator("h1")).toHaveText(
      `Monthly report — ${printed(M3)}`,
    );
    await expect(popup.getByRole("group", { name: "Print" })).toContainText(
      `${printed(M3)} · Finalised`,
    );
  });

  test("Print / Save as PDF prints the window, and the toolbar does not print", async ({
    page,
  }) => {
    await openApp(page, `?view=reports&month=${M3}`);
    const popup = await openPrint(page);
    await popup.evaluate(() => {
      window.print = () => {
        (window as unknown as { __printed: boolean }).__printed = true;
      };
    });
    await popup.getByRole("button", { name: "Print / Save as PDF" }).click();
    expect(
      await popup.evaluate(
        () => (window as unknown as { __printed?: boolean }).__printed,
      ),
    ).toBe(true);
    await popup.emulateMedia({ media: "print" });
    await expect(popup.getByRole("group", { name: "Print" })).toBeHidden();
  });

  test("the window carries no app, Fluent or shadcn chrome: one stylesheet of its own", async ({
    page,
  }) => {
    for (const skin of ["", "&showcase=1&skin=shadcn"]) {
      await openApp(page, `?view=reports&month=${M3}${skin}`);
      const popup = await openPrint(page);
      await expect(
        popup.locator(
          '[class*="ms-"], [class*="pt-"], [data-feature], [data-showcase], link[rel="stylesheet"], i[data-icon-name], svg',
        ),
      ).toHaveCount(0);
      await expect(popup.locator("style")).toHaveCount(1);
      expect(await popup.evaluate(() => document.compatMode)).toBe(
        "CSS1Compat",
      );
      await popup.close();
    }
  });

  test("a blocked window says so, and the page carries on", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      window.open = () => null;
    });
    await openApp(page, `?view=reports&month=${M3}`);
    await printButton(page).click();
    await expect(
      page.getByText("The browser blocked the print window"),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Reports" })).toBeVisible();
  });

  test("Print again while the window is open brings it back, without a second one", async ({
    page,
  }) => {
    // Count every window the app opens.
    await page.addInitScript(() => {
      const open = window.open.bind(window);
      const w = window as unknown as { __opens: number };
      w.__opens = 0;
      window.open = (...args: Parameters<typeof window.open>) => {
        w.__opens++;
        return open(...args);
      };
    });
    await openApp(page, `?view=reports&month=${M3}`);
    const popup = await openPrint(page);
    await popup.evaluate(() => {
      const w = window as unknown as { __focused: number };
      w.__focused = 0;
      const focus = window.focus.bind(window);
      window.focus = () => {
        w.__focused++;
        focus();
      };
    });
    await printButton(page).click();
    await expect
      .poll(() =>
        popup.evaluate(
          () => (window as unknown as { __focused: number }).__focused,
        ),
      )
      .toBe(1);
    expect(
      await page.evaluate(
        () => (window as unknown as { __opens: number }).__opens,
      ),
    ).toBe(1);
  });

  test("a print window reloaded or sent elsewhere is closed, and Print opens a fresh one", async ({
    page,
  }) => {
    await openApp(page, `?view=reports&month=${M3}`);
    const first = await openPrint(page);
    await first.reload();
    await expect.poll(() => first.isClosed()).toBe(true);
    const second = await openPrint(page);
    await expect(second.locator("section[data-section]")).toHaveCount(7);
  });

  test("closed, then Print again: a fresh window with the whole pack", async ({
    page,
  }) => {
    await openApp(page, `?view=reports&month=${M3}`);
    const first = await openPrint(page);
    await first.close();
    const second = await openPrint(page);
    await expect(second.locator("h1")).toHaveText(
      `Monthly report — ${printed(M3)}`,
    );
    await expect(second.locator("section[data-section]")).toHaveCount(7);
  });

  test("leaving Reports closes the window", async ({ page }) => {
    await openApp(page, `?view=reports&month=${M3}`);
    const popup = await openPrint(page);
    await page
      .getByRole("navigation", { name: "Main" })
      .getByRole("button", { name: "Projects" })
      .click();
    await expect.poll(() => popup.isClosed()).toBe(true);
  });

  test("choosing another month closes the window: it printed the month it was opened on", async ({
    page,
  }) => {
    await openApp(page, `?view=reports&month=${M3}`);
    const popup = await openPrint(page);
    await header(page).getByRole("combobox", { name: "Month" }).click();
    await page.getByRole("option", { name: name(M), exact: true }).click();
    await expect.poll(() => popup.isClosed()).toBe(true);
  });

  test("Print is the primary action on a finalised month, and secondary beside Finalise", async ({
    page,
  }) => {
    await openApp(page, `?view=reports&month=${M3}`);
    await expect(
      header(page).locator('[data-feature="report.print"]').getByRole("button"),
    ).toContainText("Print");
    // The Fluent skin's primary button.
    const primary = (p: Page) =>
      printButton(p).evaluate((b) =>
        b.classList.contains("ms-Button--primary"),
      );
    expect(await primary(page)).toBe(true);
    await openApp(page, `?view=reports&month=${M}`);
    expect(await primary(page)).toBe(false);
  });
});

const SECTIONS = [
  "Executive summary",
  "Project summaries",
  "Project detail",
  "Risk register",
  "Mitigation strategies",
  "Significant milestones",
  "Upcoming tasks",
];
const printedSection = (popup: Page, n: number) =>
  popup.locator(`section[data-section="${n}"]`);
const watermark = (popup: Page) => popup.locator(".rp-watermark");

test.describe("Print: the pack", () => {
  test("a month in progress prints all seven sections, a page each, watermarked", async ({
    page,
  }) => {
    await openApp(page, "?view=reports");
    const popup = await openPrint(page);
    await expect(popup.locator("section[data-section] > h2")).toHaveText(
      SECTIONS,
    );
    await expect(popup.locator("article.rp-project")).toHaveCount(2);
    await expect(watermark(popup)).toHaveText("Draft preview — not finalised");
    await expect(popup.locator(".rp-cover")).toContainText("Generated");
    // Printed as light grey, not darkened the way Chromium darkens light text on paper.
    expect(
      await watermark(popup).evaluate(
        (w) => getComputedStyle(w).printColorAdjust,
      ),
    ).toBe("exact");

    const breaks = await popup.evaluate(() => ({
      sections: [...document.querySelectorAll("section[data-section]")].map(
        (s) => getComputedStyle(s).breakBefore,
      ),
      projects: [...document.querySelectorAll("article.rp-project")].map(
        (s) => getComputedStyle(s).breakBefore,
      ),
      thead: [...document.querySelectorAll("thead")].map(
        (t) => getComputedStyle(t).display,
      ),
      rows: [...document.querySelectorAll("tbody tr")].map(
        (r) => getComputedStyle(r).breakInside,
      ),
    }));
    expect(breaks.sections).toEqual([
      "auto",
      "page",
      "page",
      "page",
      "page",
      "page",
      "page",
    ]);
    // The first project page shares its page with the section heading.
    expect(breaks.projects).toEqual(["auto", "page"]);
    // A header row repeats on each page while its thead stays a header group (the browser's
    // default, pinned here against an override; seen live on a two-page section), and a row
    // never splits across two pages.
    expect(breaks.thead.length).toBeGreaterThan(0);
    expect(new Set(breaks.thead)).toEqual(new Set(["table-header-group"]));
    expect(new Set(breaks.rows)).toEqual(new Set(["avoid"]));
  });

  test("the sections read as the screen does, in plain text", async ({
    page,
  }) => {
    await openApp(page, "?view=reports");
    const popup = await openPrint(page);
    // One main landmark; each section a region named by its heading.
    await expect(popup.getByRole("main")).toHaveCount(1);
    for (const title of SECTIONS)
      await expect(popup.getByRole("region", { name: title })).toHaveCount(1);
    // Short cells never wrap: "R-01", "→ Same", "Medium (4)", a date.
    const r01 = printedSection(popup, 4).locator("tbody tr", {
      hasText: "R-01",
    });
    for (const n of [0, 5, 7])
      expect(
        await r01
          .locator("td")
          .nth(n)
          .evaluate((td) => getComputedStyle(td).whiteSpace),
      ).toBe("nowrap");
    expect(
      await printedSection(popup, 5)
        .locator("tbody tr td")
        .nth(4)
        .evaluate((td) => getComputedStyle(td).whiteSpace),
    ).toBe("nowrap");
    // Section 1: the seven counts.
    await expect(printedSection(popup, 1).locator("tr")).toHaveCount(7);
    await expect(
      printedSection(popup, 1).locator("tr", { hasText: "Active projects" }),
    ).toContainText("2");
    // Section 4: the trend reads in words.
    await expect(
      printedSection(popup, 4).locator("tbody tr", { hasText: "R-01" }),
    ).toContainText("↑ Up");
    await expect(printedSection(popup, 4).locator("thead th")).toHaveText([
      "ID",
      "Risk",
      "Project",
      "Likelihood",
      "Impact",
      "Rating",
      "Owner",
      "Trend",
      "Status",
    ]);
    // Section 3: an unsubmitted project says so in every field.
    const vendor = printedSection(popup, 3).locator("article.rp-project", {
      hasText: "Vendor audit",
    });
    await expect(vendor.locator("h3")).toHaveText("Vendor audit");
    await expect(vendor.locator("dt")).toHaveText([
      "Objective",
      "Progress This Month",
      "Issues/Blockers",
      "Next Steps",
    ]);
    await expect(vendor.locator("dd").nth(1)).toHaveText("No status submitted");
    // Section 5: an overdue mitigation, as a word.
    await expect(
      printedSection(popup, 5).locator("tbody tr", {
        hasText: "Weekly vendor check-in",
      }),
    ).toContainText("Overdue");
  });

  test("a finalised month prints what was stored, with no watermark", async ({
    page,
  }) => {
    await openApp(page, `?view=reports&month=${M3}`);
    const popup = await openPrint(page);
    await expect(popup.locator("section[data-section]")).toHaveCount(7);
    await expect(watermark(popup)).toHaveCount(0);
    await expect(popup.locator(".rp-cover")).toContainText("Finalised");
    await expect(popup.locator(".rp-cover")).toContainText("Avery Park");
    await expect(printedSection(popup, 2)).toContainText("Old intranet");
    await expect(printedSection(popup, 2)).not.toContainText(
      "Intranet refresh",
    );
    await expect(printedSection(popup, 4)).toContainText("Old risk");
  });

  test("finalising the month with the window open turns it into the frozen pack", async ({
    page,
  }) => {
    await openApp(page, "?view=reports");
    const popup = await openPrint(page);
    await expect(watermark(popup)).toBeVisible();
    await header(page)
      .getByRole("button", { name: "Finalise", exact: true })
      .click();
    await page
      .getByRole("dialog", { name: `Finalise ${name(M)}?` })
      .getByRole("button", { name: "Finalise" })
      .click();
    await expect(page.getByText(`${name(M)} finalised`)).toBeVisible();
    await expect(watermark(popup)).toHaveCount(0);
    await expect(popup.locator(".rp-cover")).toContainText("Finalised");
    await expect(popup.locator(".rp-cover")).toContainText("Avery Park");
    await expect(popup.getByRole("group", { name: "Print" })).toContainText(
      `${printed(M)} · Finalised`,
    );
  });
});

test("reopening the month with the window open brings the watermark back", async ({
  page,
}) => {
  await openApp(page, `?view=reports&month=${M3}`);
  const popup = await openPrint(page);
  await expect(watermark(popup)).toHaveCount(0);
  await header(page)
    .getByRole("button", { name: "Reopen", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: `Reopen ${name(M3)}?` })
    .getByRole("button", { name: "Reopen" })
    .click();
  await expect(page.getByText(`${name(M3)} reopened`)).toBeVisible();
  await expect(watermark(popup)).toBeVisible();
  await expect(popup.locator(".rp-cover")).toContainText("Generated");
  await expect(popup.getByRole("group", { name: "Print" })).toContainText(
    `${printed(M3)} · Reopened`,
  );
});
