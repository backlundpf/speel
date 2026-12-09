import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./harness";

const list = (page: Page) => page.locator('[data-feature="tasks.list"]');
const rowOf = (page: Page, title: string) =>
  list(page).getByRole("row").filter({ hasText: title });
const flip = (page: Page, flag: "failInserts" | "failUpdates") =>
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

  test("an empty comment cannot be posted", async ({ page }) => {
    const panel = await openDetail(page);
    await panel.getByRole("textbox", { name: "Add a comment" }).fill("   ");
    await expect(
      panel.getByRole("button", { name: "Post comment" }),
    ).toBeDisabled();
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
