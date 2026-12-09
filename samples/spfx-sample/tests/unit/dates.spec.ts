import { test, expect } from "@playwright/test";
import { shortDate } from "../../src/app/shared/dates";

const today = new Date(2026, 11, 9);

test("a date this year reads month and day", () => {
  expect(shortDate(new Date(2026, 11, 29), today, "en-US")).toBe("Dec 29");
});

test("a date in another year carries its year", () => {
  expect(shortDate(new Date(2027, 0, 5), today, "en-US")).toBe("Jan 5, 2027");
  expect(shortDate(new Date(2025, 10, 30), today, "en-US")).toBe(
    "Nov 30, 2025",
  );
});
