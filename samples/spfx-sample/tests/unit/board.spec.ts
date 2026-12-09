import { test, expect } from "@playwright/test";
import {
  boardColumns,
  matchesFilter,
  type BoardTask,
} from "../../src/app/workspace/tasks/board";

const task = (
  Title: string,
  Status: BoardTask["Status"],
  DueDate: Date | null = null,
): BoardTask => ({ Title, Status, DueDate });

test.describe("boardColumns", () => {
  test("one column per status, in board order, empty ones included", () => {
    const cols = boardColumns([task("A", "Done"), task("B", "To Do")]);
    expect(cols.map((c) => c.status)).toEqual([
      "To Do",
      "In Progress",
      "Blocked",
      "Done",
    ]);
    expect(cols[2]!.tasks).toEqual([]);
  });

  test("a task with no status or an unknown one lands in To Do", () => {
    const cols = boardColumns([
      task("No status", null),
      task("Odd", "Someday" as BoardTask["Status"]),
    ]);
    expect(cols[0]!.tasks.map((t) => t.Title)).toEqual(["No status", "Odd"]);
  });

  test("dated tasks come first, soonest first, then undated, by title", () => {
    const cols = boardColumns([
      task("Zebra", "To Do"),
      task("Later", "To Do", new Date(2026, 11, 20)),
      task("Apple", "To Do"),
      task("Sooner", "To Do", new Date(2026, 11, 10)),
    ]);
    expect(cols[0]!.tasks.map((t) => t.Title)).toEqual([
      "Sooner",
      "Later",
      "Apple",
      "Zebra",
    ]);
  });
});

test("the board filter matches a title or an assignee, ignoring case", () => {
  const t = { Title: "Build home page", AssignedTo: { Title: "Avery Park" } };
  expect(matchesFilter(t, "")).toBe(true);
  expect(matchesFilter(t, "  HOME ")).toBe(true);
  expect(matchesFilter(t, "avery")).toBe(true);
  expect(matchesFilter(t, "audit")).toBe(false);
  expect(matchesFilter({ Title: null, AssignedTo: null }, "x")).toBe(false);
});
