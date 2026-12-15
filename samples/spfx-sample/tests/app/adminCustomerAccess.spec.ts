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

  test("the reload after Set up all reads the site-wide state once, not once per customer", async ({
    page,
  }) => {
    await openApp(page, "?fixture=admin");
    await expect(state(page, "Fabrikam")).toHaveText("Not set up");
    // The reload starts right after the outcome shows: mark where its reads begin.
    await page.evaluate(() => {
      const w = window as unknown as {
        __identityProvider: { reads: string[] };
        __reloadFrom?: number;
      };
      const status = document.querySelector(
        '[aria-labelledby="customer-access-title"] [role="status"]',
      )!;
      new MutationObserver(() => {
        if (status.textContent === "Set up access for 2 customers.")
          w.__reloadFrom ??= w.__identityProvider.reads.length;
      }).observe(status, {
        childList: true,
        characterData: true,
        subtree: true,
      });
    });
    await card(page).getByRole("button", { name: "Set up all" }).click();
    await expect(state(page, "Contoso")).toHaveText("Set up");
    await expect(state(page, "Fabrikam")).toHaveText("Set up");
    const reads = await page.evaluate(() => {
      const w = window as unknown as {
        __identityProvider: { reads: string[] };
        __reloadFrom: number;
      };
      return w.__identityProvider.reads.slice(w.__reloadFrom);
    });
    for (const shared of [
      "securable:web",
      "securable:list:Tags",
      "securable:list:Speel Shared Views",
    ])
      expect(reads.filter((r) => r === shared)).toHaveLength(1);
  });

  test("a reload that fails after Set up access keeps the success and adds the error", async ({
    page,
  }) => {
    await openApp(page, "?fixture=admin");
    await expect(state(page, "Fabrikam")).toHaveText("Not set up");
    // Once the outcome shows, the site's groups can no longer be read.
    await page.evaluate(() => {
      const ids = (
        window as unknown as {
          __identityProvider: { getAssociatedGroupsAsync(): Promise<unknown> };
        }
      ).__identityProvider;
      const read = ids.getAssociatedGroupsAsync.bind(ids);
      let fail = false;
      ids.getAssociatedGroupsAsync = () =>
        fail ? Promise.reject(new Error("Throttled")) : read();
      const status = document.querySelector(
        '[aria-labelledby="customer-access-title"] [role="status"]',
      )!;
      new MutationObserver(() => {
        if (status.textContent === "Set up access for Fabrikam.") fail = true;
      }).observe(status, {
        childList: true,
        characterData: true,
        subtree: true,
      });
    });
    await row(page, "Fabrikam")
      .getByRole("button", { name: "Set up access" })
      .click();
    await expect(card(page).getByRole("status")).toHaveText(
      "Set up access for Fabrikam. Could not refresh the list: Throttled",
    );
  });

  test("someone who cannot manage permissions is told so", async ({ page }) => {
    await openApp(page, "?fixture=admin&perm=none");
    await expect(card(page)).toContainText(
      "You need permission to manage permissions on this site.",
    );
    await expect(card(page).getByRole("button")).toHaveCount(0);
  });
});

// `?fixture=admin&customer=1`: Contoso is set up (its folders exist); Fabrikam is not.
test.describe("Admin: Programs", () => {
  const programs = (page: Page) =>
    page.getByRole("region", { name: "Programs" });
  const newProgram = async (page: Page, title: string, customer?: string) => {
    await programs(page).getByRole("button", { name: "New program" }).click();
    const form = page.getByRole("dialog", { name: "New program" });
    await form.getByRole("textbox", { name: "Title" }).fill(title);
    if (customer) {
      await form
        .getByRole("combobox", { name: "Customer" })
        .fill(customer.slice(0, 3));
      await page.getByRole("option", { name: customer }).click();
    }
    await form.getByRole("button", { name: "Save" }).click();
    return form;
  };
  const inFolder = (page: Page) =>
    page.evaluate(async () => {
      const w = window as unknown as {
        __ctx: {
          programs: {
            where(f: (b: unknown) => unknown): {
              toArrayAsync(): Promise<{ Title: string }[]>;
            };
          };
        };
      };
      return (
        await w.__ctx.programs
          .where((b) =>
            (
              b as { inFolder(p: string, o: { recursive: boolean }): unknown }
            ).inFolder("customer-1", { recursive: true }),
          )
          .toArrayAsync()
      ).map((p) => p.Title);
    });

  test("a customer's program goes in its folder; an internal one at the root", async ({
    page,
  }) => {
    await openApp(page, "?fixture=admin&customer=1");
    let form = await newProgram(page, "Contoso extras", "Contoso");
    await expect(form).toHaveCount(0);
    form = await newProgram(page, "Back office");
    await expect(form).toHaveCount(0);
    expect(await inFolder(page)).toEqual(["Contoso extras"]);
    await expect(programs(page)).toContainText("Back office");
  });

  test("a customer that is not set up is refused", async ({ page }) => {
    await openApp(page, "?fixture=admin&customer=1");
    const form = await newProgram(page, "Fabrikam extras", "Fabrikam");
    await expect(
      form.getByText("Set up this customer's access on Admin first."),
    ).toBeVisible();
  });
});
