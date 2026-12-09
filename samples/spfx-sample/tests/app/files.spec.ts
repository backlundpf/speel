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
