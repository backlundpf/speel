import { test, expect, type Page } from "@playwright/test";
import { openApp } from "./harness";

const library = (page: Page) => page.locator('[data-feature="files.library"]');
const rowOf = (page: Page, title: string) =>
  library(page).getByRole("row").filter({ hasText: title });

test("lists the project's files with their folder and a link to each", async ({
  page,
}) => {
  await openApp(page, "?project=1&tab=files");
  const brief = rowOf(page, "Brief");
  await expect(brief).toHaveCount(1);
  await expect(brief.getByText("Specs", { exact: true })).toBeVisible();
  await expect(brief.locator('[data-icon-name="WordDocument"]')).toHaveCount(1);
  await expect(brief.getByRole("link", { name: "brief.docx" })).toHaveAttribute(
    "href",
    /\/ProjectArtifacts\/Specs\/brief\.docx$/,
  );
});

test("Upload file adds a file to this project", async ({ page }) => {
  await openApp(page, "?project=1&tab=files");
  await page.getByRole("button", { name: "Upload file" }).click();
  const form = page.getByRole("dialog", { name: "Upload file" });
  await form.locator('input[type="file"]').setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("meeting notes"),
  });
  await form.getByRole("textbox", { name: "Title" }).fill("Notes");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("File uploaded")).toBeVisible();
  await expect(rowOf(page, "Notes")).toHaveCount(1);
});

test("deleting a file asks first", async ({ page }) => {
  await openApp(page, "?project=1&tab=files");
  await rowOf(page, "Brief").getByRole("button", { name: "Delete" }).click();
  await page
    .getByRole("dialog", { name: "Delete file?" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(page.getByText("File deleted")).toBeVisible();
  await expect(rowOf(page, "Brief")).toHaveCount(0);
});

test("with no files, one block says so and offers the upload", async ({
  page,
}) => {
  await openApp(page, "?project=1&tab=files");
  await rowOf(page, "Brief").getByRole("button", { name: "Delete" }).click();
  await page
    .getByRole("dialog", { name: "Delete file?" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(page.getByText("File deleted")).toBeVisible();
  const empty = library(page);
  await expect(empty.getByText("No files yet")).toBeVisible();
  await expect(empty.getByRole("searchbox")).toHaveCount(0);
  await expect(empty.getByRole("table")).toHaveCount(0);
  await expect(empty.getByRole("grid")).toHaveCount(0);
  await empty.getByRole("button", { name: "Upload file" }).click();
  await expect(
    page.getByRole("dialog", { name: "Upload file" }),
  ).toBeAttached();
});

test("when the files cannot load, it says so and offers Retry, not an empty library", async ({
  page,
}) => {
  await openApp(page, "?project=1");
  await expect(
    page.getByRole("heading", { name: "Intranet refresh", level: 2 }),
  ).toBeVisible();
  await page.evaluate(() => {
    (
      window as unknown as { __provider: { readsFail: boolean } }
    ).__provider.readsFail = true;
  });
  await page.getByRole("tab", { name: "Files" }).click();
  const files = library(page);
  await expect(files.getByText("Could not load files")).toBeVisible();
  await expect(files.getByText("No files yet")).toHaveCount(0);
  await expect(files.getByRole("button", { name: "Upload file" })).toHaveCount(
    0,
  );
  await page.evaluate(() => {
    (
      window as unknown as { __provider: { readsFail: boolean } }
    ).__provider.readsFail = false;
  });
  await files.getByRole("button", { name: "Retry" }).click();
  await expect(files.getByText("brief.docx")).toBeVisible();
});
