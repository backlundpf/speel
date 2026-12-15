import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./harness";

// `?portal=1`: the fixture reads as a Contoso customer would. Its context's provider refuses
// the internal-only lists the way SharePoint refuses a list a user cannot see, logging each
// refusal in window.__refused, and returns only rows under the `customer-1` folders of the
// customer-visible lists (and only Contoso's own Customers row).

type W = {
  __refused: string[];
  __ctx: Record<string, { toArrayAsync(): Promise<unknown[]> }>;
};

/** The titles a read of one of the context's sets returns. */
const titles = (page: Page, set: string): Promise<string[]> =>
  page.evaluate(async (set) => {
    const rows = (await (window as unknown as W).__ctx[
      set
    ]!.toArrayAsync()) as { Title: string | null }[];
    return rows.map((r) => r.Title ?? "").sort();
  }, set);

/** A read of one of the context's sets: its error's message and status, or "read". */
const refusal = (
  page: Page,
  set: string,
): Promise<{ message: string; status: unknown } | "read"> =>
  page.evaluate(async (set) => {
    try {
      await (window as unknown as W).__ctx[set]!.toArrayAsync();
      return "read" as const;
    } catch (e) {
      return {
        message: (e as Error).message,
        status: (e as { status?: unknown }).status,
      };
    }
  }, set);

const refused = (page: Page): Promise<string[]> =>
  page.evaluate(() => [...(window as unknown as W).__refused]);

test.describe("a fixture that reads as a customer", () => {
  test.beforeEach(async ({ page }) => {
    await openApp(page, "?portal=1");
  });

  test("starts with nothing refused", async ({ page }) => {
    expect(await refused(page)).toEqual([]);
  });

  test("an internal list is refused as SharePoint refuses it, and logged", async ({
    page,
  }) => {
    const r = await refusal(page, "risks");
    expect(r).not.toBe("read");
    expect(r).toMatchObject({ status: 404 });
    expect((r as { message: string }).message).toContain(
      "List 'Risks' does not exist",
    );
    expect(await refused(page)).toEqual(["Risks"]);
  });

  test("every internal-only list is refused", async ({ page }) => {
    for (const set of [
      "risks",
      "mitigations",
      "taskComments",
      "reports",
      "reportProjects",
    ])
      expect(await refusal(page, set), set).toMatchObject({
        status: 404,
        message: expect.stringContaining("does not exist"),
      });
    expect(await refused(page)).toEqual([
      "Risks",
      "Mitigations",
      "TaskComments",
      "MonthlyReports",
      "ReportProjects",
    ]);
  });

  test("Projects returns only the customer's project", async ({ page }) => {
    expect(await titles(page, "projects")).toEqual(["Contoso portal site"]);
  });

  test("Customers returns only the customer's own row", async ({ page }) => {
    expect(await titles(page, "customers")).toEqual(["Contoso"]);
  });

  test("Programs and Tasks return only rows in the customer's folder", async ({
    page,
  }) => {
    expect(await titles(page, "programs")).toEqual(["Contoso portal"]);
    expect(await titles(page, "tasks")).toEqual([
      "Approve the design",
      "Build the portal",
      "Write the brief",
    ]);
    expect(await refused(page)).toEqual([]);
  });
});
