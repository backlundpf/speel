import { test, expect } from "@playwright/test";
import { fileIconName } from "../../src/app/workspace/fileType";

test("a file's icon follows its extension, case aside", () => {
  expect(fileIconName("brief.docx")).toBe("WordDocument");
  expect(fileIconName("Budget.XLSX")).toBe("ExcelDocument");
  expect(fileIconName("deck.pptx")).toBe("PowerPointDocument");
  expect(fileIconName("scan.pdf")).toBe("PDF");
  expect(fileIconName("photo.jpeg")).toBe("FileImage");
  expect(fileIconName("diagram.png")).toBe("FileImage");
  expect(fileIconName("notes.txt")).toBe("TextDocument");
  expect(fileIconName("archive")).toBe("Page");
  expect(fileIconName(null)).toBe("Page");
});
