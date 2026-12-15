import { test, expect } from "./fixtures/auth.fixtures";
import { ProjectDashboardPage } from "./pages/projectDashboard.page";

/**
 * E2E (live) smoke: the Customer Portal page loads its web part, and the portal lists
 * projects. Needs `SitePages/CustomerPortal.aspx` with the Customer Portal web part on it —
 * the owner creates it once the solution package is deployed.
 */
test("the customer portal page opens on its projects", async ({ authPage }) => {
  const dashboard = new ProjectDashboardPage(authPage);
  await dashboard.open("portal");
  await expect(
    authPage.getByRole("heading", { name: "Customer Portal", level: 2 }),
  ).toBeVisible();
  // The projects table has loaded: its search box shows.
  await expect(
    authPage.getByRole("searchbox", { name: "Search", exact: true }),
  ).toBeVisible({ timeout: 60_000 });
  // Nothing the portal shows can be changed from it. Inside the web part only: SharePoint's
  // own page chrome has New and Edit buttons of its own.
  await expect(
    authPage
      .locator(".pt-app")
      .getByRole("button", { name: /\b(New|Edit|Delete|Upload)\b/ }),
  ).toHaveCount(0);
});
