import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./harness";

// `?fixture=admin` renders the Admin page's cards over the fixture: Contoso has a stored
// group but no folders yet (drifted), Fabrikam is not set up.
const card = (page: Page) =>
  page.getByRole("region", { name: "Customer access" });
const row = (page: Page, customer: string) =>
  card(page).getByRole("row").filter({ hasText: customer });
/** The row's access state: "Not set up", "Set up", or "Drifted" with what differs. */
const state = (page: Page, customer: string) =>
  row(page, customer).getByRole("cell").nth(1);

test.describe("Admin: Customer access", () => {
  test("lists each customer with where its access stands", async ({ page }) => {
    await openApp(page, "?fixture=admin");
    await expect(state(page, "Fabrikam")).toHaveText("Not set up");
    await expect(state(page, "Contoso")).toContainText("Drifted");
    // A drifted row names what differs: Contoso has a group but no folders yet.
    await expect(state(page, "Contoso")).toContainText("Tasks folder");
  });

  test("Set up access turns a customer Set up", async ({ page }) => {
    await openApp(page, "?fixture=admin");
    await row(page, "Fabrikam")
      .getByRole("button", { name: "Set up access" })
      .click();
    await expect(state(page, "Fabrikam")).toHaveText("Set up");
    await expect(card(page).getByRole("status")).toHaveText(
      "Set up access for Fabrikam.",
    );
  });

  test("Set up all sets up every customer", async ({ page }) => {
    await openApp(page, "?fixture=admin");
    await card(page).getByRole("button", { name: "Set up all" }).click();
    await expect(card(page).getByRole("status")).toHaveText(
      "Set up access for 2 customers.",
    );
    await expect(state(page, "Contoso")).toHaveText("Set up");
    await expect(state(page, "Fabrikam")).toHaveText("Set up");
  });

  test("someone who cannot manage permissions is told so", async ({ page }) => {
    await openApp(page, "?fixture=admin&perm=none");
    await expect(card(page)).toContainText(
      "You need permission to manage permissions on this site.",
    );
    await expect(card(page).getByRole("button")).toHaveCount(0);
  });
});
