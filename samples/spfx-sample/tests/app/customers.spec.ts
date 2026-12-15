import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./harness";

// The fixture's customers: Contoso (with program "Contoso portal") and Fabrikam (with
// "Fabrikam rollout"); "Northwind rollout" belongs to no customer.
const newProjectForm = async (page: Page) => {
  await openApp(page, "");
  await page.getByRole("button", { name: "New project" }).click();
  return page.getByRole("dialog", { name: "New project" });
};
const pick = async (
  page: Page,
  form: ReturnType<Page["locator"]>,
  field: string,
  typed: string,
  option: string,
) => {
  const box = form.getByRole("combobox", { name: field });
  await box.fill(typed);
  await page.getByRole("option", { name: option }).click();
};
const PROGRAM_ERROR = "Choose one of this customer's programs.";

test.describe("Customers on projects", () => {
  test("a customer project's program must be one of that customer's", async ({
    page,
  }) => {
    const form = await newProjectForm(page);
    await pick(page, form, "Customer", "Con", "Contoso");
    await pick(page, form, "Program", "Fab", "Fabrikam rollout");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(form.getByText(PROGRAM_ERROR)).toBeVisible();
  });

  test("a program that is not the customer's own is refused too", async ({
    page,
  }) => {
    const form = await newProjectForm(page);
    await pick(page, form, "Customer", "Con", "Contoso");
    await pick(page, form, "Program", "North", "Northwind rollout");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(form.getByText(PROGRAM_ERROR)).toBeVisible();
  });

  test("the customer's own program, or any program on an internal project, is fine", async ({
    page,
  }) => {
    const form = await newProjectForm(page);
    await pick(page, form, "Customer", "Con", "Contoso");
    await pick(page, form, "Program", "Con", "Contoso portal");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(form.getByText("Title is required.").first()).toBeVisible();
    await expect(form.getByText(PROGRAM_ERROR)).toHaveCount(0);

    const internal = await newProjectForm(page);
    await pick(page, internal, "Program", "Fab", "Fabrikam rollout");
    await internal.getByRole("button", { name: "Save" }).click();
    await expect(internal.getByText(PROGRAM_ERROR)).toHaveCount(0);
  });

  test("the project form's Program picker offers no inline create", async ({
    page,
  }) => {
    const form = await newProjectForm(page);
    await form.getByRole("combobox", { name: "Program" }).fill("Zeta");
    // With a creator the list would offer `Add "Zeta"` instead of saying so.
    await expect(page.getByText("No matches.")).toBeVisible();
    await expect(page.getByText('Add "Zeta"')).toHaveCount(0);
  });

  test("a project's customer cannot be changed once it exists", async ({
    page,
  }) => {
    await openApp(page, "?project=1");
    await page
      .locator('[data-feature="workspace.header"]')
      .getByRole("button", { name: "Edit project" })
      .click();
    const form = page.getByRole("dialog", { name: "Edit: Intranet refresh" });
    await expect(
      form.getByRole("combobox", { name: "Customer" }),
    ).toBeDisabled();
  });

  test("a program's customer is fixed after create too", async ({ page }) => {
    await openApp(page, "");
    const enabled = await page.evaluate(() => {
      type Nav = { name: string; enabled: unknown };
      const ctx = (
        window as unknown as {
          __ctx: {
            model: {
              entityTypes: { ctor: { name: string }; navigations(): Nav[] }[];
            };
          };
        }
      ).__ctx;
      const programs = ctx.model.entityTypes.find(
        (e) => e.ctor.name === "Programs",
      )!;
      const nav = programs.navigations().find((n) => n.name === "Customer")!;
      const at = (mode: string) =>
        typeof nav.enabled === "function"
          ? (nav.enabled as (c: unknown) => boolean)({
              mode,
              values: {},
              value: null,
            })
          : nav.enabled;
      return { create: at("create"), edit: at("edit") };
    });
    expect(enabled).toEqual({ create: true, edit: false });
  });
});
