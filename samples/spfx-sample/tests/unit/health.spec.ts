import { test, expect } from "@playwright/test";
import { dueState, projectHealth } from "../../src/app/projects/health";

const today = new Date(2026, 11, 8, 15, 30); // mid-afternoon: health compares dates, not times
const due = (y: number, m: number, d: number): Date => new Date(y, m - 1, d);

test.describe("projectHealth", () => {
  test("a complete project is done, even past its due date", () => {
    expect(
      projectHealth({ Status: "Complete", DueDate: due(2026, 11, 1) }, today),
    ).toBe("done");
  });

  test("a project with no due date has no health", () => {
    expect(projectHealth({ Status: "Active", DueDate: null }, today)).toBe(
      "none",
    );
  });

  test("due yesterday is late", () => {
    expect(
      projectHealth({ Status: "Active", DueDate: due(2026, 12, 7) }, today),
    ).toBe("late");
  });

  test("due today is due soon, not late", () => {
    expect(
      projectHealth({ Status: "Active", DueDate: due(2026, 12, 8) }, today),
    ).toBe("due-soon");
  });

  test("due within 14 days is due soon", () => {
    expect(
      projectHealth({ Status: "Active", DueDate: due(2026, 12, 22) }, today),
    ).toBe("due-soon");
  });

  test("due in 15 days is on track", () => {
    expect(
      projectHealth({ Status: "Active", DueDate: due(2026, 12, 23) }, today),
    ).toBe("on-track");
  });
});

test.describe("dueState", () => {
  test("done wins over any date", () => {
    expect(dueState(due(2026, 11, 1), true, today)).toBe("done");
  });

  test("no date and not done has no state", () => {
    expect(dueState(null, false, today)).toBe("none");
  });

  test("yesterday is late", () => {
    expect(dueState(due(2026, 12, 7), false, today)).toBe("late");
  });

  test("today is due soon", () => {
    expect(dueState(due(2026, 12, 8), false, today)).toBe("due-soon");
  });

  test("14 days out is due soon, 15 is on track", () => {
    expect(dueState(due(2026, 12, 22), false, today)).toBe("due-soon");
    expect(dueState(due(2026, 12, 23), false, today)).toBe("on-track");
  });
});
