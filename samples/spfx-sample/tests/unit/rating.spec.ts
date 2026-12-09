import { test, expect } from "@playwright/test";
import {
  byRating,
  mitigationState,
  mitigationSummary,
  rating,
  riskId,
  topRisks,
} from "../../src/app/risks/rating";

const today = new Date(2026, 11, 9, 12, 0); // noon: overdue compares dates, not times
const day = (d: number): Date => new Date(2026, 11, d);

test.describe("rating", () => {
  const cells: [string, string, number, string][] = [
    ["High", "High", 9, "High"],
    ["High", "Medium", 6, "High"],
    ["High", "Low", 3, "Medium"],
    ["Medium", "High", 6, "High"],
    ["Medium", "Medium", 4, "Medium"],
    ["Medium", "Low", 2, "Low"],
    ["Low", "High", 3, "Medium"],
    ["Low", "Medium", 2, "Low"],
    ["Low", "Low", 1, "Low"],
  ];
  for (const [l, i, score, band] of cells)
    test(`${l} likelihood × ${i} impact is ${score}, ${band}`, () => {
      expect(rating(l, i)).toEqual({ score, band });
    });

  test("a missing or unknown level has no rating", () => {
    expect(rating(null, "High")).toBeNull();
    expect(rating("High", undefined)).toBeNull();
    expect(rating("High", "Bogus")).toBeNull();
  });
});

test.describe("riskId", () => {
  test("is R- and the item id, padded to two digits", () => {
    expect(riskId(1)).toBe("R-01");
    expect(riskId(9)).toBe("R-09");
    expect(riskId(12)).toBe("R-12");
    expect(riskId(112)).toBe("R-112");
  });
});

test.describe("byRating", () => {
  test("highest score first, then lowest id; unrated last", () => {
    const rows = [
      { Id: 1, Likelihood: "Low", Impact: "Low" },
      { Id: 5, Likelihood: "High", Impact: "High" },
      { Id: 2, Likelihood: "High", Impact: "High" },
      { Id: 3, Likelihood: null, Impact: "High" },
    ];
    expect([...rows].sort(byRating).map((r) => r.Id)).toEqual([2, 5, 1, 3]);
  });
});

test.describe("mitigationState", () => {
  test("due today is not overdue", () => {
    expect(
      mitigationState({ Status: "In progress", DueDate: day(9) }, today),
    ).toBe("In progress");
  });
  test("due yesterday and not done is overdue", () => {
    expect(
      mitigationState({ Status: "In progress", DueDate: day(8) }, today),
    ).toBe("Overdue");
  });
  test("done is never overdue", () => {
    expect(mitigationState({ Status: "Done", DueDate: day(8) }, today)).toBe(
      "Done",
    );
  });
  test("no due date and no status reads Not started", () => {
    expect(mitigationState({ Status: null, DueDate: null }, today)).toBe(
      "Not started",
    );
  });
});

test.describe("mitigationSummary", () => {
  test("counts, overdue ones, and the next date still open", () => {
    expect(
      mitigationSummary(
        [
          { Status: "Done", DueDate: day(4) },
          { Status: "In progress", DueDate: day(8) },
          { Status: "Not started", DueDate: day(12) },
        ],
        today,
      ),
    ).toEqual({ total: 3, overdue: 1, nextDue: day(8) });
  });
  test("none has no next date", () => {
    expect(mitigationSummary([], today)).toEqual({
      total: 0,
      overdue: 0,
      nextDue: null,
    });
  });
});

test.describe("topRisks", () => {
  test("the three highest-rated open risks, in order", () => {
    const rows = [
      { Id: 1, Likelihood: "High", Impact: "High", IsOpen: false },
      { Id: 2, Likelihood: "Low", Impact: "Low", IsOpen: true },
      { Id: 3, Likelihood: "High", Impact: "Medium", IsOpen: true },
      { Id: 4, Likelihood: "Medium", Impact: "Medium", IsOpen: true },
      { Id: 5, Likelihood: "Medium", Impact: "Low", IsOpen: null },
    ];
    expect(topRisks(rows).map((r) => r.Id)).toEqual([3, 4, 5]);
  });
});
