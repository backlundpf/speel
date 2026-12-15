import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./harness";
import { addMonths, monthKey, monthName } from "../../src/app/status/months";

// `?customer=1`: Contoso's access is set up before the app renders, and it has a project —
// "Contoso portal site", id 5 (its folder row took 4), in Projects/customer-1 — with last month's status a draft, in
// ProjectStatuses/customer-1, the team's alone (window.__customer has the ids). This month
// has no status yet. Projects 1 to 3 are internal.
const CUSTOMER = "?customer=1&project=5";
const today = new Date();
const M = monthKey(today);
const M1 = addMonths(M, -1);
const name = (key: string) => monthName(key, today, "en-US");

type W = {
  __ctx: Record<
    string,
    {
      where(f: (b: unknown) => unknown): { toArrayAsync(): Promise<unknown[]> };
    }
  >;
  __identityProvider: {
    reads: string[];
    calls: string[];
    failNext(op: string): void;
    getSecurableAsync(
      r: unknown,
    ): Promise<{ HasUniqueRoleAssignments: boolean }>;
  };
  __customer: { project: number; draft: number };
  __provider: { seedRow(list: object, row: object): number };
};

/** Titles of a set's rows inside `customer-1` (and its subfolders). */
const inCustomerFolder = (page: Page, set: string): Promise<string[]> =>
  page.evaluate(async (set) => {
    const w = window as unknown as W;
    const rows = (await w.__ctx[set]!.where((b) =>
      (
        b as { inFolder(p: string, o: { recursive: boolean }): unknown }
      ).inFolder("customer-1", { recursive: true }),
    ).toArrayAsync()) as { Title: string | null; FileLeafRef?: string }[];
    return rows.map((r) => r.Title ?? r.FileLeafRef ?? "");
  }, set);
/** How often a status's permissions were read: each sync reads them once. */
const syncs = (page: Page, statusId: number): Promise<number> =>
  page.evaluate(
    (key) =>
      (window as unknown as W).__identityProvider.reads.filter((r) => r === key)
        .length,
    `securable:item:ProjectStatuses:${statusId}`,
  );
const unique = (page: Page, statusId: number): Promise<boolean> =>
  page.evaluate(
    async (id) =>
      (
        await (window as unknown as W).__identityProvider.getSecurableAsync({
          kind: "item",
          list: "ProjectStatuses",
          id,
        })
      ).HasUniqueRoleAssignments,
    statusId,
  );
const ids = (page: Page) =>
  page.evaluate(() => (window as unknown as W).__customer);
const pick = async (
  page: Page,
  form: ReturnType<Page["locator"]>,
  field: string,
  typed: string,
  option: string,
) => {
  await form.getByRole("combobox", { name: field }).fill(typed);
  await page.getByRole("option", { name: option }).click();
};
/** Picks a day of the shown month in a date field: not today's, which is drawn apart. */
const pickDay = async (
  page: Page,
  form: ReturnType<Page["locator"]>,
  field: string,
) => {
  const day = today.getDate() === 20 ? "21" : "20";
  await form.getByRole("combobox", { name: field }).click();
  await page
    .locator('button[class*="dayButton"]')
    .filter({ hasText: new RegExp(`^${day}$`) })
    .first()
    .click();
};
const choose = async (
  page: Page,
  form: ReturnType<Page["locator"]>,
  field: string,
  option: string,
) => {
  await form.getByRole("combobox", { name: field }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
};
/** Fills the new-project form's required fields, with `program`. */
const fillProject = async (
  page: Page,
  form: ReturnType<Page["locator"]>,
  title: string,
  program: [typed: string, option: string],
) => {
  await form.getByRole("textbox", { name: "Title" }).fill(title);
  await choose(page, form, "Status", "Active");
  await choose(page, form, "Priority", "Medium");
  await pickDay(page, form, "Due Date");
  await pick(page, form, "Program", ...program);
};
const card = (page: Page, key: string) =>
  page.getByRole("group", { name: `${name(key)} status` });

test.describe("Customer records live in the customer's folder", () => {
  test("a new customer project goes in the customer's folder; an internal one does not", async ({
    page,
  }) => {
    await openApp(page, "?customer=1");
    await page.getByRole("button", { name: "New project" }).click();
    let form = page.getByRole("dialog", { name: "New project" });
    await pick(page, form, "Customer", "Con", "Contoso");
    await fillProject(page, form, "Portal phase 2", ["Con", "Contoso portal"]);
    await form.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Project created")).toBeVisible();

    await page.getByRole("button", { name: "New project" }).click();
    form = page.getByRole("dialog", { name: "New project" });
    await fillProject(page, form, "Office move", [
      "North",
      "Northwind rollout",
    ]);
    await form.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Project created").last()).toBeVisible();
    await expect(form).toHaveCount(0);

    const mine = await inCustomerFolder(page, "projects");
    expect(mine).toContain("Portal phase 2");
    expect(mine).not.toContain("Office move");
  });

  test("a customer that is not set up is refused, and nothing is saved", async ({
    page,
  }) => {
    await openApp(page, "");
    await page.getByRole("button", { name: "New project" }).click();
    const form = page.getByRole("dialog", { name: "New project" });
    await pick(page, form, "Customer", "Fab", "Fabrikam");
    await fillProject(page, form, "Rollout 2", ["Fab", "Fabrikam rollout"]);
    await form.getByRole("button", { name: "Save" }).click();
    await expect(
      form.getByText("Set up this customer's access on Admin first."),
    ).toBeVisible();
    await expect(form).toBeAttached();
    expect(
      await page.evaluate(async () => {
        const w = window as unknown as W;
        const all = (await w.__ctx["projects"]!.where((b) =>
          (b as { Title: { eq(v: string): unknown } }).Title.eq("Rollout 2"),
        ).toArrayAsync()) as unknown[];
        return all.length;
      }),
    ).toBe(0);
  });

  test("a customer project's new task and milestone go in its folder", async ({
    page,
  }) => {
    await openApp(page, `${CUSTOMER}&tab=tasks`);
    await page.getByRole("button", { name: "New task" }).first().click();
    let form = page.getByRole("dialog", { name: "New task" });
    await form.getByRole("textbox", { name: "Title" }).fill("Kick-off");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Task created")).toBeVisible();
    expect(await inCustomerFolder(page, "tasks")).toEqual(["Kick-off"]);

    await openApp(page, `${CUSTOMER}&tab=milestones`);
    await page.getByRole("button", { name: "New milestone" }).first().click();
    form = page.getByRole("dialog", { name: "New milestone" });
    await form.getByRole("textbox", { name: "Milestone" }).fill("Launch");
    await pickDay(page, form, "Planned date");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Milestone created")).toBeVisible();
    expect(await inCustomerFolder(page, "milestones")).toEqual(["Launch"]);
  });

  test("an internal project's new task stays at the list's root", async ({
    page,
  }) => {
    await openApp(page, "?customer=1&project=1&tab=tasks");
    await page.getByRole("button", { name: "New task" }).first().click();
    const form = page.getByRole("dialog", { name: "New task" });
    await form.getByRole("textbox", { name: "Title" }).fill("Inside job");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Task created")).toBeVisible();
    expect(await inCustomerFolder(page, "tasks")).toEqual([]);
  });

  test("a customer project's upload goes in its folder, a subfolder inside it, shown without it", async ({
    page,
  }) => {
    await openApp(page, `${CUSTOMER}&tab=files`);
    const upload = async (file: string, folder?: string) => {
      await page.getByRole("button", { name: "Upload file" }).first().click();
      const form = page.getByRole("dialog", { name: "Upload file" });
      await form.locator('input[type="file"]').setInputFiles({
        name: file,
        mimeType: "text/plain",
        buffer: Buffer.from("notes"),
      });
      await form.getByRole("textbox", { name: "Title" }).fill(file);
      if (folder)
        await form.getByRole("textbox", { name: "Folder" }).fill(folder);
      await form.getByRole("button", { name: "Save" }).click();
      await expect(form).toHaveCount(0);
    };
    await upload("top.txt");
    await upload("deep.txt", "Specs");
    expect((await inCustomerFolder(page, "artifacts")).sort()).toEqual([
      "Contract",
      "deep.txt",
      "top.txt",
    ]);
    const library = page.locator('[data-feature="files.library"]');
    await expect(
      library.getByRole("link", { name: "deep.txt" }),
    ).toHaveAttribute(
      "href",
      /\/ProjectArtifacts\/customer-1\/Specs\/deep\.txt$/,
    );
    // The folder people see leaves the customer's own out (the fixture's contract.docx
    // sits in customer-1/Specs; the fake's uploads carry no FileDirRef to show).
    const contract = library
      .getByRole("row")
      .filter({ hasText: "contract.docx" });
    await expect(contract.getByText("Specs", { exact: true })).toBeVisible();
    await expect(contract).not.toContainText("customer-1");
  });
});

test("a file's edit form shows no Folder input and never the customer's folder", async ({
  page,
}) => {
  await openApp(page, `${CUSTOMER}&tab=files`);
  const library = page.locator('[data-feature="files.library"]');
  const contract = library
    .getByRole("row")
    .filter({ hasText: "contract.docx" });
  await contract.getByRole("button", { name: "Edit" }).click();
  const form = page.getByRole("dialog", { name: /^Edit:/ });
  await expect(form.getByRole("textbox", { name: "Title" })).toBeVisible();
  await expect(form.getByRole("textbox", { name: "Folder" })).toHaveCount(0);
  await expect(form).not.toContainText("customer-1");
});

test.describe("Customer statuses: drafts stay the team's", () => {
  test("Start puts the status in the customer's folder, as the team's alone", async ({
    page,
  }) => {
    await openApp(page, `${CUSTOMER}&tab=status`);
    await card(page, M)
      .getByRole("button", { name: `Start ${name(M)} status` })
      .click();
    await expect(page.getByText("Status started")).toBeVisible();
    const title = `Contoso portal site — ${M}`;
    expect(await inCustomerFolder(page, "statuses")).toContain(title);
    const id = await page.evaluate(async (title) => {
      const w = window as unknown as W;
      const rows = (await w.__ctx["statuses"]!.where((b) =>
        (b as { Title: { eq(v: string): unknown } }).Title.eq(title),
      ).toArrayAsync()) as { Id: number }[];
      return rows[0]!.Id;
    }, title);
    await expect.poll(() => unique(page, id)).toBe(true);
  });

  test("Submit opens the status to the customer; Back to draft closes it; Save draft changes nothing", async ({
    page,
  }) => {
    await openApp(page, `${CUSTOMER}&tab=status`);
    const { draft } = await ids(page);
    expect(await unique(page, draft)).toBe(true);
    const c = card(page, M1);
    await c
      .getByRole("radiogroup", { name: "RAG" })
      .getByText("Green", { exact: true })
      .click();
    await c.getByRole("textbox", { name: "Key update" }).fill("On track");

    let before = await syncs(page, draft);
    await c.getByRole("button", { name: "Save draft" }).click();
    await expect(page.getByText("Status saved")).toBeVisible();
    expect(await syncs(page, draft)).toBe(before);

    await c.getByRole("button", { name: "Submit" }).click();
    await expect(page.getByText("Status submitted")).toBeVisible();
    await expect.poll(() => syncs(page, draft)).toBe(before + 1);
    await expect.poll(() => unique(page, draft)).toBe(false);

    before = await syncs(page, draft);
    await c.getByRole("button", { name: "Back to draft" }).click();
    await expect(page.getByText("Status back to draft")).toBeVisible();
    await expect.poll(() => syncs(page, draft)).toBe(before + 1);
    await expect.poll(() => unique(page, draft)).toBe(true);
  });

  test("a save whose permission update fails says so", async ({ page }) => {
    await openApp(page, `${CUSTOMER}&tab=status`);
    const c = card(page, M1);
    await c
      .getByRole("radiogroup", { name: "RAG" })
      .getByText("Green", { exact: true })
      .click();
    await c.getByRole("textbox", { name: "Key update" }).fill("On track");
    await page.evaluate(() =>
      (window as unknown as W).__identityProvider.failNext("getSecurable"),
    );
    await c.getByRole("button", { name: "Submit" }).click();
    await expect(page.getByText("Status submitted")).toBeVisible();
    await expect(
      page.getByText(
        "Saved, but who can see it was not updated. Run Customer access on Admin to repair.",
      ),
    ).toBeVisible();
  });

  test("without identity, starting a customer's status says its permissions were not set", async ({
    page,
  }) => {
    await openApp(page, `${CUSTOMER}&tab=status&fixture=no-identity`);
    await card(page, M)
      .getByRole("button", { name: `Start ${name(M)} status` })
      .click();
    await expect(page.getByText("Status started")).toBeVisible();
    await expect(
      page.getByText(
        "Saved, but who can see it was not updated. Run Customer access on Admin to repair.",
      ),
    ).toBeVisible();
  });

  test("without identity, submitting a customer's status says its permissions were not set", async ({
    page,
  }) => {
    await openApp(page, `${CUSTOMER}&tab=status&fixture=no-identity`);
    const c = card(page, M1);
    await c
      .getByRole("radiogroup", { name: "RAG" })
      .getByText("Green", { exact: true })
      .click();
    await c.getByRole("textbox", { name: "Key update" }).fill("On track");
    await c.getByRole("button", { name: "Submit" }).click();
    await expect(page.getByText("Status submitted")).toBeVisible();
    await expect(
      page.getByText(
        "Saved, but who can see it was not updated. Run Customer access on Admin to repair.",
      ),
    ).toBeVisible();
  });

  test("an internal project's status changes touch no permissions", async ({
    page,
  }) => {
    await openApp(page, "?customer=1&project=2&tab=status");
    const c = card(page, M);
    await c
      .getByRole("radiogroup", { name: "RAG" })
      .getByText("Red", { exact: true })
      .click();
    await c.getByRole("textbox", { name: "Key update" }).fill("Late");
    await c.getByRole("button", { name: "Submit" }).click();
    await expect(page.getByText("Status submitted")).toBeVisible();
    expect(await syncs(page, 3)).toBe(0);
  });

  test("finalising and reopening a month touch no status permissions", async ({
    page,
  }) => {
    await openApp(page, `?customer=1&view=reports&month=${M1}`);
    // A customer status submitted for the month: finalise locks it, reopen unlocks it.
    const submitted = await page.evaluate(
      (M1) =>
        (window as unknown as W).__provider.seedRow(
          { kind: "title", value: "ProjectStatuses" },
          {
            Title: `Contoso portal site — ${M1} (2)`,
            Month: M1,
            State: "Submitted",
            Rag: "Green",
            KeyUpdate: "Done",
            ProjectId: 5,
            __folder: "/sites/dev/ProjectStatuses/customer-1",
          },
        ),
      M1,
    );
    const before = await page.evaluate(
      () => (window as unknown as W).__identityProvider.calls.length,
    );
    const header = page.locator('[data-feature="reports.month"]');
    await header.getByRole("button", { name: "Finalise", exact: true }).click();
    await page
      .getByRole("dialog", { name: `Finalise ${name(M1)}?` })
      .getByRole("button", { name: "Finalise" })
      .click();
    await expect(page.getByText(`${name(M1)} finalised`)).toBeVisible();
    await header.getByRole("button", { name: "Reopen", exact: true }).click();
    await page
      .getByRole("dialog", { name: `Reopen ${name(M1)}?` })
      .getByRole("button", { name: "Reopen" })
      .click();
    await expect(header.locator(".pt-pill")).toHaveText("Reopened");
    expect(await syncs(page, submitted)).toBe(0);
    const touched = await page.evaluate(
      (before) =>
        (window as unknown as W).__identityProvider.calls
          .slice(before)
          .filter((c) => c.includes(":item:ProjectStatuses:")),
      before,
    );
    expect(touched).toEqual([]);
  });
});

test.describe("Demo seed", () => {
  test("seeds a project in each set-up customer's folders, and skips the rest", async ({
    page,
  }) => {
    await openApp(page, "?customer=1");
    const seed = () =>
      page.evaluate(async () => {
        const w = window as unknown as {
          __seedCustomers(): Promise<{ seeded: string[]; skipped: string[] }>;
        };
        return w.__seedCustomers();
      });
    expect(await seed()).toEqual({
      seeded: ["Contoso"],
      skipped: ["Fabrikam"],
    });
    expect(await inCustomerFolder(page, "programs")).toEqual([
      "Contoso services",
    ]);
    expect(await inCustomerFolder(page, "projects")).toContain(
      "Contoso rollout",
    );
    expect(await inCustomerFolder(page, "tasks")).toEqual(["Agree scope"]);
    expect(await inCustomerFolder(page, "milestones")).toEqual(["Go live"]);
    const statuses = await inCustomerFolder(page, "statuses");
    expect(statuses).toContain(`Contoso rollout — ${M}`);
    expect(statuses).toContain(`Contoso rollout — ${M1}`);
    // This month's is a draft: the team's alone.
    const draftId = await page.evaluate(async (title) => {
      const w = window as unknown as W;
      const rows = (await w.__ctx["statuses"]!.where((b) =>
        (b as { Title: { eq(v: string): unknown } }).Title.eq(title),
      ).toArrayAsync()) as { Id: number; State: string }[];
      return rows[0]!.State === "Draft" ? rows[0]!.Id : -1;
    }, `Contoso rollout — ${M}`);
    expect(await unique(page, draftId)).toBe(true);
    // A customer program left at the list's root (the customer cannot read it there) is
    // a customer's no more.
    const portal = await page.evaluate(async () => {
      const w = window as unknown as W;
      const rows = (await w.__ctx["programs"]!.where((b) =>
        (b as { Title: { eq(v: string): unknown } }).Title.eq("Contoso portal"),
      ).toArrayAsync()) as { CustomerId: number | null }[];
      return rows[0]!.CustomerId;
    });
    expect(portal).toBeNull();

    // Idempotent: a second run adds nothing.
    await seed();
    expect(
      (await inCustomerFolder(page, "projects")).filter(
        (t) => t === "Contoso rollout",
      ),
    ).toHaveLength(1);
    expect(await inCustomerFolder(page, "tasks")).toEqual(["Agree scope"]);
  });
});
