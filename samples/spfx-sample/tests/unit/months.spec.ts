import { test, expect } from "@playwright/test";
import {
  addMonths,
  monthKey,
  monthName,
  monthShort,
  openMonths,
} from "../../src/app/status/months";

const L = "en-US";

test.describe("month keys", () => {
  test("a date's month is YYYY-MM in local time", () => {
    expect(monthKey(new Date(2026, 0, 31))).toBe("2026-01");
    expect(monthKey(new Date(2026, 11, 1))).toBe("2026-12");
  });

  test("adding months crosses years both ways", () => {
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2025-12", 1)).toBe("2026-01");
    expect(addMonths("2026-05", -13)).toBe("2025-04");
    expect(addMonths("2026-05", 0)).toBe("2026-05");
  });
});

test.describe("open months", () => {
  test("this month and last, newest first", () => {
    expect(openMonths(new Date(2026, 11, 9), new Set())).toEqual([
      "2026-12",
      "2026-11",
    ]);
  });

  test("in January, last month is last year's December", () => {
    expect(openMonths(new Date(2026, 0, 3), new Set())).toEqual([
      "2026-01",
      "2025-12",
    ]);
  });

  test("a finalised month is no longer open", () => {
    expect(openMonths(new Date(2026, 0, 3), new Set(["2025-12"]))).toEqual([
      "2026-01",
    ]);
  });
});

test.describe("month labels", () => {
  const jan3 = new Date(2026, 0, 3);
  test("this year's month reads its name alone", () => {
    expect(monthName("2026-01", jan3, L)).toBe("January");
    expect(monthShort("2026-01", jan3, L)).toBe("Jan");
  });
  test("another year's month carries the year", () => {
    expect(monthName("2025-12", jan3, L)).toBe("December 2025");
    expect(monthShort("2025-12", jan3, L)).toBe("Dec 2025");
  });
});
