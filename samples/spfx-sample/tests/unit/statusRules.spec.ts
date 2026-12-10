import { test, expect } from "@playwright/test";
import {
  carryForward,
  latestBefore,
  milestonesHit,
  monthState,
  newStatusValues,
  pastMonths,
  statusFor,
  suggestPercent,
  type StatusRow,
} from "../../src/app/status/statusRules";

const row = (Month: string, State: string, extra: Partial<StatusRow> = {}) =>
  ({ ProjectId: 1, Month, State, Rag: null, ...extra }) as StatusRow;

test.describe("suggested % complete", () => {
  test("done hours over all estimated hours, when any task has an estimate", () => {
    expect(
      suggestPercent([
        { Status: "Done", EstimateHours: 6 },
        { Status: "To Do", EstimateHours: 2 },
        { Status: "Done", EstimateHours: null },
        { Status: "To Do", EstimateHours: 4 },
      ]),
    ).toBe(50);
  });
  test("done tasks over all tasks, when none has an estimate", () => {
    expect(
      suggestPercent([
        { Status: "Done", EstimateHours: null },
        { Status: "To Do", EstimateHours: null },
        { Status: "Blocked", EstimateHours: null },
        { Status: null, EstimateHours: null },
      ]),
    ).toBe(25);
  });
  test("nothing to suggest with no tasks", () => {
    expect(suggestPercent([])).toBeNull();
  });
  test("every task done is 100", () => {
    expect(
      suggestPercent([
        { Status: "Done", EstimateHours: null },
        { Status: "Done", EstimateHours: null },
      ]),
    ).toBe(100);
  });
  test("a whole percent", () => {
    expect(
      suggestPercent([
        { Status: "Done", EstimateHours: null },
        { Status: "To Do", EstimateHours: null },
        { Status: "To Do", EstimateHours: null },
      ]),
    ).toBe(33);
  });
});

test.describe("carry forward", () => {
  test("nothing earlier carries nothing", () => {
    expect(carryForward(null)).toEqual({ Issues: null, NextSteps: null });
  });
  test("issues and next steps copy from the earlier status", () => {
    expect(carryForward({ Issues: "Late content", NextSteps: "Ship" })).toEqual(
      { Issues: "Late content", NextSteps: "Ship" },
    );
  });
});

test.describe("latest earlier status", () => {
  test("the greatest month below, in any state, never the month itself", () => {
    const rows = [
      row("2026-10", "Submitted"),
      row("2026-11", "Draft"),
      row("2026-12", "Draft"),
    ];
    expect(latestBefore(rows, "2026-12")).toBe(rows[1]);
  });
  test("none earlier", () => {
    expect(latestBefore([row("2026-12", "Draft")], "2026-12")).toBeNull();
  });
  test("a row with no valid month is skipped", () => {
    const rows = [row("2026-10", "Draft"), row("bogus", "Draft")];
    expect(latestBefore(rows, "2026-12")).toBe(rows[0]);
  });
});

test.describe("milestones hit", () => {
  test("those with an actual date in the month", () => {
    expect(
      milestonesHit(
        [
          { ActualDate: new Date(2026, 11, 1) },
          { ActualDate: new Date(2026, 11, 31) },
          { ActualDate: new Date(2026, 10, 30) },
          { ActualDate: null },
        ],
        "2026-12",
      ),
    ).toBe(2);
  });
});

test.describe("a new status", () => {
  test("pre-filled: carried text, blank update and progress, suggested %", () => {
    expect(
      newStatusValues({
        projectTitle: "Intranet refresh",
        month: "2026-12",
        tasks: [
          { Status: "Done", EstimateHours: null },
          { Status: "To Do", EstimateHours: null },
        ],
        previous: row("2026-11", "Submitted", { Issues: "A", NextSteps: "B" }),
      }),
    ).toEqual({
      Title: "Intranet refresh — 2026-12",
      Month: "2026-12",
      State: "Draft",
      Rag: null,
      KeyUpdate: null,
      Progress: null,
      PercentComplete: 50,
      Issues: "A",
      NextSteps: "B",
    });
  });
  test("an untitled project still names the status", () => {
    expect(
      newStatusValues({
        projectTitle: "  ",
        month: "2026-12",
        tasks: [],
        previous: null,
      }).Title,
    ).toBe("(Untitled project) — 2026-12");
  });
});

test.describe("a month's state", () => {
  test("no row is None", () => {
    expect(monthState([row("2026-11", "Submitted")], "2026-12")).toBe("None");
  });
  test("a row's state", () => {
    expect(monthState([row("2026-12", "Draft")], "2026-12")).toBe("Draft");
    expect(monthState([row("2026-12", "Locked")], "2026-12")).toBe("Locked");
    expect(monthState([row("2026-12", "Submitted")], "2026-12")).toBe(
      "Submitted",
    );
  });
  test("an unknown state reads Draft", () => {
    expect(monthState([row("2026-12", "Weird")], "2026-12")).toBe("Draft");
  });
});

test.describe("one status per month, even when there are two", () => {
  test("the month's status is its lowest id", () => {
    const rows = [
      row("2026-12", "Submitted", { Id: 9, Rag: "Red" }),
      row("2026-12", "Draft", { Id: 4 }),
    ];
    expect(statusFor(rows, "2026-12")).toBe(rows[1]);
    expect(monthState(rows, "2026-12")).toBe("Draft");
  });
  test("none for a month with no row", () => {
    expect(
      statusFor([row("2026-11", "Draft", { Id: 1 })], "2026-12"),
    ).toBeNull();
  });
});

test.describe("past months", () => {
  const dec9 = new Date(2026, 11, 9);
  test("months before the oldest open one, newest first, one row each", () => {
    const rows = [
      row("2026-09", "Submitted", { Id: 1 }),
      row("2026-10", "Submitted", { Id: 2 }),
      row("2026-10", "Draft", { Id: 7 }),
      row("2026-11", "Draft", { Id: 3 }),
      row("2026-12", "Draft", { Id: 4 }),
      row("2027-02", "Draft", { Id: 5 }),
      row("bogus", "Draft", { Id: 6 }),
    ];
    expect(
      pastMonths(rows, ["2026-12", "2026-11"], dec9).map((r) => r.Id),
    ).toEqual([2, 1]);
  });
  test("with no open month, every month up to this one is past", () => {
    const rows = [
      row("2026-09", "Submitted", { Id: 1 }),
      row("2026-12", "Locked", { Id: 2 }),
      row("2027-01", "Draft", { Id: 3 }),
    ];
    expect(pastMonths(rows, [], dec9).map((r) => r.Id)).toEqual([2, 1]);
  });
});
