import { test, expect } from "@playwright/test";
import { openApp } from "./harness";

test("a bare URL opens Projects, marked current in the navigation", async ({
  page,
}) => {
  await openApp(page, "");
  const nav = page.getByRole("navigation");
  await expect(nav.getByRole("button", { name: "Projects" })).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test("an unknown view opens Projects rather than nothing", async ({ page }) => {
  await openApp(page, "?view=bogus");
  await expect(
    page.getByRole("navigation").getByRole("button", { name: "Projects" }),
  ).toHaveAttribute("aria-current", "page");
});
