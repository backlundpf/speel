import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./harness";

// `?fixture=admin` renders the Admin page's Report Managers card over the fixture's identity.
const card = (page: Page) =>
  page.getByRole("region", { name: "Report Managers" });
const ensure = (page: Page) =>
  card(page).getByRole("button", { name: "Ensure Report Managers group" });
const result = (page: Page) => card(page).getByRole("status");
const calls = (page: Page): Promise<string[]> =>
  page.evaluate(() => [
    ...(window as unknown as { __identityProvider: { calls: string[] } })
      .__identityProvider.calls,
  ]);

test.describe("Admin: Report Managers", () => {
  test("creates the group and adds you; a second run changes nothing", async ({
    page,
  }) => {
    await openApp(page, "?fixture=admin&reportGroup=none");
    await expect(card(page)).toContainText(
      "Report managers can finalise and reopen the monthly report.",
    );
    await ensure(page).click();
    await expect(result(page)).toHaveText(
      "Created the Report Managers group and added you.",
    );
    const made = await calls(page);
    expect(made).toContain("createGroup:Report Managers");
    expect(made.filter((c) => c.startsWith("addGroupMember:"))).toHaveLength(1);

    await ensure(page).click();
    await expect(result(page)).toHaveText(
      "The Report Managers group exists and you are in it.",
    );
    expect(await calls(page)).toEqual(made);
  });

  test("adds you to a group you are not in", async ({ page }) => {
    await openApp(page, "?fixture=admin&reportGroup=other");
    await ensure(page).click();
    await expect(result(page)).toHaveText(
      "Added you to the Report Managers group.",
    );
  });

  test("leaves a group you are already in alone", async ({ page }) => {
    await openApp(page, "?fixture=admin");
    await ensure(page).click();
    await expect(result(page)).toHaveText(
      "The Report Managers group exists and you are in it.",
    );
  });

  test("a create that fails says so", async ({ page }) => {
    await openApp(page, "?fixture=admin&reportGroup=none");
    await page.evaluate(() => {
      (
        window as unknown as {
          __identityProvider: { failGroupCreate: boolean };
        }
      ).__identityProvider.failGroupCreate = true;
    });
    await ensure(page).click();
    await expect(result(page)).toContainText("Could not set up the group:");
  });
});
