import { test, expect } from "@playwright/test";
import { nextMilestones, progressOf } from "../../src/app/workspace/overview";

test("progress counts done tasks and each status, in board order", () => {
  const p = progressOf([
    { Status: "Done" },
    { Status: "In Progress" },
    { Status: "To Do" },
    { Status: null },
    { Status: "Blocked" },
  ]);
  expect(p.done).toBe(1);
  expect(p.total).toBe(5);
  // A task with no (or an unknown) status counts where the board shows it: To Do.
  expect(p.byStatus).toEqual([
    { status: "To Do", count: 2 },
    { status: "In Progress", count: 1 },
    { status: "Blocked", count: 1 },
    { status: "Done", count: 1 },
  ]);
});

test("no tasks: nothing done of nothing", () => {
  expect(progressOf([]).total).toBe(0);
  expect(progressOf([]).done).toBe(0);
});

const d = (day: number) => new Date(2026, 11, day);
const m = (
  Title: string,
  Status: string,
  PlannedDate: Date | null,
  ForecastDate: Date | null = null,
) => ({ Title, Status, PlannedDate, ForecastDate });

test("next milestones: open ones only, by forecast else plan, three at most", () => {
  const ms = [
    m("done", "Complete", d(1)),
    m("late", "At Risk", d(2)),
    m("undated", "Planned", null),
    m("slipped", "Planned", d(3), d(20)),
    m("soon", "On Track", d(10)),
    m("later", "Planned", d(15)),
  ];
  expect(nextMilestones(ms).map((x) => x.Title)).toEqual([
    "late",
    "soon",
    "later",
  ]);
  expect(nextMilestones(ms, 10).map((x) => x.Title)).toEqual([
    "late",
    "soon",
    "later",
    "slipped",
    "undated",
  ]);
});
