import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./harness";

const list = (page: Page) => page.locator('[data-feature="tasks.list"]');
const rowOf = (page: Page, title: string) =>
  list(page).getByRole("row").filter({ hasText: title });
const flip = (
  page: Page,
  flag: "failInserts" | "failUpdates" | "failReadsAfterWrite",
) =>
  page.evaluate((f) => {
    (window as unknown as { __provider: Record<string, boolean> }).__provider[
      f
    ] = true;
  }, flag);

test.describe("task list", () => {
  test("lists this project's tasks and no other's", async ({ page }) => {
    await openApp(page, "?project=1&tab=tasks&tasks=list");
    for (const t of [
      "Draft wireframes",
      "Build home page",
      "Content audit",
      "Accessibility review",
    ])
      await expect(rowOf(page, t)).toHaveCount(1);
    await expect(list(page).getByText("Collect contracts")).toHaveCount(0);
  });

  test("due dates read as dates, without a time", async ({ page }) => {
    await openApp(page, "?project=1&tab=tasks&tasks=list");
    const row = rowOf(page, "Build home page");
    await expect(row).toHaveCount(1);
    expect(await row.textContent()).not.toMatch(/\d:\d\d/);
  });

  test("New task adds a task to this project", async ({ page }) => {
    await openApp(page, "?project=1&tab=tasks&tasks=list");
    await page.getByRole("button", { name: "New task" }).click();
    const form = page.getByRole("dialog", { name: "New task" });
    await form
      .getByRole("textbox", { name: "Title" })
      .fill("Write release notes");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Task created")).toBeVisible();
    await expect(rowOf(page, "Write release notes")).toHaveCount(1);
  });

  test("a new task that fails to save and is cancelled leaves nothing pending", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=tasks&tasks=list");
    await flip(page, "failInserts");
    await page.getByRole("button", { name: "New task" }).click();
    const form = page.getByRole("dialog", { name: "New task" });
    await form.getByRole("textbox", { name: "Title" }).fill("Ghost task");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(form.getByRole("alert").first()).toBeVisible();
    await form.getByRole("button", { name: "Cancel" }).click();
    const pending = await page.evaluate(() =>
      (
        window as unknown as {
          __ctx: { changeTracker: { hasChanges(): boolean } };
        }
      ).__ctx.changeTracker.hasChanges(),
    );
    expect(pending).toBe(false);
  });

  test("deleting a task asks first", async ({ page }) => {
    await openApp(page, "?project=1&tab=tasks&tasks=list");
    await rowOf(page, "Content audit")
      .getByRole("button", { name: "Delete" })
      .click();
    await page
      .getByRole("dialog", { name: "Delete task?" })
      .getByRole("button", { name: "Delete", exact: true })
      .click();
    await expect(page.getByText("Task deleted")).toBeVisible();
    await expect(rowOf(page, "Content audit")).toHaveCount(0);
  });
});

test.describe("task detail", () => {
  const openDetail = async (page: Page) => {
    await openApp(page, "?project=1&tab=tasks&tasks=list");
    await list(page)
      .getByRole("button", { name: "Build home page", exact: true })
      .click();
    return page.getByRole("dialog", { name: "Build home page" });
  };

  test("shows the task and its comments", async ({ page }) => {
    const panel = await openDetail(page);
    const comments = panel.getByRole("list", { name: "Comments" });
    await expect(comments).toContainText("Header is done");
    await expect(comments).toContainText("Avery Park");
  });

  test("an empty comment is not posted, and the box says why", async ({
    page,
  }) => {
    const panel = await openDetail(page);
    const comments = panel.getByRole("list", { name: "Comments" });
    await expect(comments.getByRole("listitem")).toHaveCount(1);
    await panel.getByRole("textbox", { name: "Add a comment" }).fill("   ");
    await panel.getByRole("button", { name: "Post comment" }).click();
    await expect(panel.getByText("Write a comment first.")).toBeVisible();
    await expect(page.getByText("Comment posted")).toHaveCount(0);
    await expect(comments.getByRole("listitem")).toHaveCount(1);
  });

  test("the panel's header shows the status and offers Edit and More", async ({
    page,
  }) => {
    const panel = await openDetail(page);
    await expect(panel.locator(".pt-pill")).toHaveText("In Progress");
    await expect(panel.getByRole("button", { name: "Edit" })).toBeVisible();
    await panel.getByRole("button", { name: "More task actions" }).click();
    await expect(
      page.getByRole("menuitem", { name: "Delete task" }),
    ).toBeVisible();
  });

  test("view mode leaves out what is empty; edit mode shows every field", async ({
    page,
  }) => {
    const panel = await openDetail(page);
    await expect(panel.getByText("Assigned to", { exact: true })).toBeVisible();
    await expect(panel.getByText("Estimate (h)", { exact: true })).toHaveCount(
      0,
    );
    await expect(panel.getByText("Notes", { exact: true })).toHaveCount(0);
    await panel.getByRole("button", { name: "Edit" }).click();
    await expect(
      panel.getByRole("spinbutton", { name: "Estimate (h)" }),
    ).toBeVisible();
    await expect(panel.getByText("Notes", { exact: true })).toBeVisible();
  });

  test("Edit puts focus in the form; Cancel puts it back on Edit", async ({
    page,
  }) => {
    const panel = await openDetail(page);
    await panel.getByRole("button", { name: "Edit" }).click();
    await expect(panel.getByRole("textbox", { name: "Title" })).toBeFocused();
    await panel.getByRole("button", { name: "Cancel" }).click();
    await expect(panel.getByRole("button", { name: "Edit" })).toBeFocused();
  });

  test("editing saves, then reads again", async ({ page }) => {
    const panel = await openDetail(page);
    await panel.getByRole("button", { name: "Edit" }).click();
    await panel
      .getByRole("textbox", { name: "Title" })
      .fill("Build the home page");
    await panel.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Task saved")).toBeVisible();
    const renamed = page.getByRole("dialog", { name: "Build the home page" });
    await expect(renamed.getByRole("button", { name: "Edit" })).toBeFocused();
  });

  test("More › Delete task deletes it and closes the panel", async ({
    page,
  }) => {
    const panel = await openDetail(page);
    await panel.getByRole("button", { name: "More task actions" }).click();
    await page.getByRole("menuitem", { name: "Delete task" }).click();
    await page
      .getByRole("dialog", { name: "Delete task?" })
      .getByRole("button", { name: "Delete", exact: true })
      .click();
    await expect(page.getByText("Task deleted")).toBeVisible();
    await expect(
      page.getByRole("dialog", { name: "Build home page" }),
    ).toHaveCount(0);
    await expect(rowOf(page, "Build home page")).toHaveCount(0);
  });

  test("posting a comment lists it and clears the box", async ({ page }) => {
    const panel = await openDetail(page);
    const box = panel.getByRole("textbox", { name: "Add a comment" });
    await box.fill("Ship Friday");
    await panel.getByRole("button", { name: "Post comment" }).click();
    await expect(panel.getByRole("list", { name: "Comments" })).toContainText(
      "Ship Friday",
    );
    await expect(box).toHaveValue("");
  });

  test("a comment that posted but could not refresh is not reported as failed", async ({
    page,
  }) => {
    const panel = await openDetail(page);
    await flip(page, "failReadsAfterWrite");
    const box = panel.getByRole("textbox", { name: "Add a comment" });
    await box.fill("Ship Friday");
    await panel.getByRole("button", { name: "Post comment" }).click();
    await expect(page.getByText("Comment posted")).toBeVisible();
    await expect(page.getByText("Could not refresh comments")).toBeVisible();
    await expect(page.getByText("Could not post comment")).toHaveCount(0);
    await expect(box).toHaveValue("");
  });

  test("a comment that fails to post keeps its text", async ({ page }) => {
    const panel = await openDetail(page);
    await flip(page, "failInserts");
    const box = panel.getByRole("textbox", { name: "Add a comment" });
    await box.fill("Ship Friday");
    await panel.getByRole("button", { name: "Post comment" }).click();
    await expect(page.getByText("Could not post comment")).toBeVisible();
    await expect(box).toHaveValue("Ship Friday");
  });
});

test.describe("task board", () => {
  const board = (page: Page) => page.locator('[data-feature="tasks.board"]');
  const column = (page: Page, status: string) =>
    board(page).getByRole("region", { name: status, exact: true });
  const card = (page: Page, title: string) =>
    board(page).getByRole("group", { name: title, exact: true });
  const moveButton = (page: Page, title: string) =>
    card(page, title).getByRole("button", {
      name: `More actions for "${title}"`,
    });
  const slowWrites = (page: Page, delays: number[]) =>
    page.evaluate((d) => {
      (
        window as unknown as { __provider: { writeDelays: number[] } }
      ).__provider.writeDelays = d;
    }, delays);
  const storedStatus = (page: Page, title: string) =>
    page.evaluate(async (t) => {
      const ctx = (
        window as unknown as {
          __provider: {
            readsFail: boolean;
            getItemsPagedAsync(
              s: unknown,
              f: string[],
              n: number,
            ): Promise<{ items: Record<string, unknown>[] }>;
          };
        }
      ).__provider;
      ctx.readsFail = false;
      const { items } = await ctx.getItemsPagedAsync(
        { kind: "title", value: "Tasks" },
        ["Title", "Status"],
        500,
      );
      return items.find((i) => i.Title === t)?.Status;
    }, title);

  test("a second move while the first is saving keeps both cards where they went", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=tasks");
    await expect(card(page, "Content audit")).toBeVisible();
    await slowWrites(page, [1000, 6000]);
    await card(page, "Content audit").dragTo(column(page, "Done"));
    await card(page, "Accessibility review").dragTo(
      column(page, "In Progress"),
    );
    // The first save lands at ~1s and refreshes; the second is in flight until ~6s.
    await page.waitForTimeout(2500);
    // Read once, now: a retrying assertion would wait out the second save.
    expect(await column(page, "In Progress").textContent()).toContain(
      "Accessibility review",
    );
    expect(await column(page, "Done").textContent()).toContain("Content audit");
  });

  test("a card cannot be moved again until its move has saved", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=tasks");
    await expect(card(page, "Content audit")).toBeVisible();
    await slowWrites(page, [1500]);
    await card(page, "Content audit").dragTo(column(page, "Done"));
    await expect(card(page, "Content audit")).toHaveAttribute(
      "aria-busy",
      "true",
    );
    await moveButton(page, "Content audit").click();
    const inProgress = page.getByRole("menuitemcheckbox", {
      name: "In Progress",
    });
    await expect(inProgress).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(card(page, "Content audit")).not.toHaveAttribute(
      "aria-busy",
      "true",
      { timeout: 5000 },
    );
    await moveButton(page, "Content audit").click();
    await expect(inProgress).toBeEnabled();
  });

  test("a move that saved but could not refresh stays moved and says so", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=tasks");
    await expect(card(page, "Content audit")).toBeVisible();
    await flip(page, "failReadsAfterWrite");
    await card(page, "Content audit").dragTo(column(page, "Done"));
    await expect(page.getByText("Moved, but could not refresh")).toBeVisible();
    await expect(page.getByText("Could not move task")).toHaveCount(0);
    await expect(column(page, "Done")).toContainText("Content audit");
    expect(await storedStatus(page, "Content audit")).toBe("Done");
  });

  test("moving by keyboard keeps focus on the card's menu button and announces it", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=tasks");
    await moveButton(page, "Content audit").focus();
    await page.keyboard.press("Enter");
    // The menu opens with focus on its first status (To Do); Done is three down.
    await expect(
      page.getByRole("menuitemcheckbox", { name: "To Do" }),
    ).toBeFocused();
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowDown");
    await expect(
      page.getByRole("menuitemcheckbox", { name: "Done" }),
    ).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(column(page, "Done")).toContainText("Content audit");
    await expect(moveButton(page, "Content audit")).toBeFocused();
    await expect(board(page).getByRole("status")).toHaveText(
      'Moved "Content audit" to Done.',
    );
  });

  test("places each task in its status column", async ({ page }) => {
    await openApp(page, "?project=1&tab=tasks");
    await expect(column(page, "In Progress")).toContainText("Build home page");
    await expect(column(page, "Blocked")).toContainText("Accessibility review");
    await expect(card(page, "Content audit")).toContainText("Late");
    await expect(board(page).getByText("Collect contracts")).toHaveCount(0);
  });

  test("dragging a card to another column moves the task", async ({ page }) => {
    await openApp(page, "?project=1&tab=tasks");
    await card(page, "Content audit").dragTo(column(page, "In Progress"));
    await expect(column(page, "In Progress")).toContainText("Content audit");
    await expect(column(page, "In Progress").getByRole("heading")).toHaveText(
      /^In Progress\s*2/,
    );
    // Saved, not just redrawn: the list reads it back from storage.
    await page.getByRole("button", { name: "List", exact: true }).click();
    await expect(
      rowOf(page, "Content audit").getByText("In Progress"),
    ).toBeVisible();
  });

  test("the Move menu moves a task without a mouse drag", async ({ page }) => {
    await openApp(page, "?project=1&tab=tasks");
    await moveButton(page, "Accessibility review").click();
    await page.getByRole("menuitemcheckbox", { name: "Done" }).click();
    await expect(column(page, "Done")).toContainText("Accessibility review");
  });

  test("a move that fails puts the card back and leaves nothing pending", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=tasks");
    await expect(card(page, "Content audit")).toBeVisible();
    await flip(page, "failUpdates");
    await card(page, "Content audit").dragTo(column(page, "Done"));
    await expect(page.getByText("Could not move task")).toBeVisible();
    await expect(column(page, "To Do")).toContainText("Content audit");
    await expect(column(page, "Done")).not.toContainText("Content audit");
    const pending = await page.evaluate(() =>
      (
        window as unknown as {
          __ctx: { changeTracker: { hasChanges(): boolean } };
        }
      ).__ctx.changeTracker.hasChanges(),
    );
    expect(pending).toBe(false);
  });

  test("List switches to the table and says so in the URL", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=tasks");
    await page.getByRole("button", { name: "List", exact: true }).click();
    await expect(page).toHaveURL(/tasks=list/);
    await expect(list(page)).toBeVisible();
    await expect(board(page)).toHaveCount(0);
  });
  test("a card shows its assignee, a short due date and how it stands", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=tasks");
    const build = card(page, "Build home page");
    await expect(build.getByRole("img", { name: "Avery Park" })).toBeVisible();
    const due = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
    await expect(build).toContainText(
      due.toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    );
    await expect(build).toContainText("Due soon");
    expect(await build.textContent()).not.toMatch(/\d:\d\d/);
  });

  test("More › Open shows the task", async ({ page }) => {
    await openApp(page, "?project=1&tab=tasks");
    await moveButton(page, "Build home page").click();
    await page.getByRole("menuitem", { name: "Open" }).click();
    await expect(
      page.getByRole("dialog", { name: "Build home page" }),
    ).toBeAttached();
  });

  test("More › Delete asks, then removes the card", async ({ page }) => {
    await openApp(page, "?project=1&tab=tasks");
    await moveButton(page, "Content audit").click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page
      .getByRole("dialog", { name: "Delete task?" })
      .getByRole("button", { name: "Delete", exact: true })
      .click();
    await expect(page.getByText("Task deleted")).toBeVisible();
    await expect(card(page, "Content audit")).toHaveCount(0);
  });

  const deleteCard = async (page: Page, title: string) => {
    await moveButton(page, title).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page
      .getByRole("dialog", { name: "Delete task?" })
      .getByRole("button", { name: "Delete", exact: true })
      .click();
    await expect(page.getByText("Task deleted").last()).toBeVisible();
    await expect(card(page, title)).toHaveCount(0);
  };

  test("after a delete, focus goes to the next card in the lane", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=tasks");
    await moveButton(page, "Build home page").click();
    await page.getByRole("menuitemcheckbox", { name: "To Do" }).click();
    await expect(column(page, "To Do").getByRole("group")).toHaveCount(2);
    await deleteCard(page, "Content audit");
    await expect(moveButton(page, "Build home page")).toBeFocused();
  });

  test("after deleting a lane's last card, focus goes to Add task, or to the lane", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=tasks");
    await deleteCard(page, "Content audit");
    await expect(
      column(page, "To Do").getByRole("button", { name: "Add task" }),
    ).toBeFocused();
    await deleteCard(page, "Accessibility review");
    await expect(column(page, "Blocked")).toBeFocused();
  });

  test("a task with a blank title opens as (Untitled task)", async ({
    page,
  }) => {
    await openApp(page, "?project=2");
    await expect(
      page.getByRole("heading", { name: "Vendor audit", level: 2 }),
    ).toBeVisible();
    await page.evaluate(() => {
      (
        window as unknown as {
          __provider: {
            seedRow: (list: object, row: object) => number;
          };
        }
      ).__provider.seedRow(
        { kind: "title", value: "Tasks" },
        { Title: "  ", Status: "To Do", ProjectId: 2 },
      );
    });
    await page.getByRole("tab", { name: "Tasks" }).click();
    await card(page, "(Untitled task)")
      .getByRole("button", { name: "(Untitled task)", exact: true })
      .click();
    const panel = page.getByRole("dialog", { name: "(Untitled task)" });
    await expect(panel).toBeAttached();
    await expect(panel.getByRole("button", { name: "Edit" })).toBeVisible();
  });

  test("Add task at the foot of To Do adds a task there", async ({ page }) => {
    await openApp(page, "?project=1&tab=tasks");
    await column(page, "To Do")
      .getByRole("button", { name: "Add task" })
      .click();
    const form = page.getByRole("dialog", { name: "New task" });
    await form.getByRole("textbox", { name: "Title" }).fill("Plan launch");
    await form.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Task created")).toBeVisible();
    await expect(column(page, "To Do")).toContainText("Plan launch");
  });

  test("the filter box narrows the board by title or assignee", async ({
    page,
  }) => {
    await openApp(page, "?project=1&tab=tasks");
    const filter = page.getByRole("searchbox", { name: "Filter tasks" });
    await filter.fill("avery");
    await expect(card(page, "Build home page")).toBeVisible();
    await expect(card(page, "Content audit")).toHaveCount(0);
    await filter.fill("audit");
    await expect(card(page, "Content audit")).toBeVisible();
    await expect(card(page, "Build home page")).toHaveCount(0);
  });

  test("only the Blocked lane carries an accent", async ({ page }) => {
    await openApp(page, "?project=1&tab=tasks");
    await expect(column(page, "Blocked")).toHaveAttribute(
      "data-accent",
      "danger",
    );
    await expect(column(page, "To Do")).not.toHaveAttribute("data-accent");
  });

  test("Board and List say which one is showing", async ({ page }) => {
    await openApp(page, "?project=1&tab=tasks");
    await expect(
      page.getByRole("button", { name: "Board", exact: true }),
    ).toHaveAttribute("aria-current", "true");
    await page.getByRole("button", { name: "List", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "List", exact: true }),
    ).toHaveAttribute("aria-current", "true");
  });
});
