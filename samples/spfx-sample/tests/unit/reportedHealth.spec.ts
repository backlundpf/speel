import { test, expect } from "@playwright/test";
import {
  healthRank,
  healthText,
  healthView,
  latestSubmitted,
} from "../../src/app/status/reportedHealth";
import type { StatusRow } from "../../src/app/status/statusRules";

const today = new Date(2026, 11, 9, 12, 0);
const L = "en-US";
const row = (Month: string, State: string, Rag: string | null): StatusRow => ({
  ProjectId: 1,
  Month,
  State,
  Rag,
});
const onTrack = { Status: "Active", DueDate: new Date(2027, 5, 1) };
const late = { Status: "Active", DueDate: new Date(2026, 10, 1) };

test.describe("reported health", () => {
  const submitted = [
    row("2026-10", "Submitted", "Green"),
    row("2026-11", "Submitted", "Yellow"),
  ];
  test("the latest submitted status's RAG and month", () => {
    expect(healthView(onTrack, submitted, today)).toEqual({
      kind: "reported",
      rag: "Yellow",
      month: "2026-11",
    });
  });
  test("a draft never changes it", () => {
    expect(
      healthView(
        onTrack,
        [...submitted, row("2026-12", "Draft", "Red")],
        today,
      ),
    ).toEqual({ kind: "reported", rag: "Yellow", month: "2026-11" });
  });
  test("a locked status counts as submitted", () => {
    expect(
      latestSubmitted([
        row("2026-10", "Submitted", "Green"),
        row("2026-11", "Locked", "Red"),
      ])?.Rag,
    ).toBe("Red");
  });
  test("a submitted status with no RAG is skipped", () => {
    expect(
      healthView(
        onTrack,
        [
          row("2026-10", "Submitted", "Green"),
          row("2026-11", "Submitted", null),
        ],
        today,
      ),
    ).toEqual({ kind: "reported", rag: "Green", month: "2026-10" });
  });
  test("of two statuses for one month, only the month's own (lowest id) counts", () => {
    expect(
      latestSubmitted([
        { ...row("2026-10", "Submitted", "Green"), Id: 1 },
        { ...row("2026-11", "Draft", null), Id: 2 },
        { ...row("2026-11", "Submitted", "Red"), Id: 3 },
      ])?.Rag,
    ).toBe("Green");
  });
  test("a submitted status with no valid month is skipped", () => {
    expect(latestSubmitted([row("Nov", "Submitted", "Red")])).toBeNull();
  });
  test("with none submitted, the schedule decides", () => {
    expect(healthView(late, [row("2026-12", "Draft", "Red")], today)).toEqual({
      kind: "schedule",
      health: "late",
    });
  });
});

test.describe("health as text and rank", () => {
  test("reported reads the RAG and short month", () => {
    expect(
      healthText(
        { kind: "reported", rag: "Yellow", month: "2026-11" },
        today,
        L,
      ),
    ).toBe("Yellow · Nov");
  });
  test("schedule says so", () => {
    expect(healthText({ kind: "schedule", health: "late" }, today, L)).toBe(
      "Late · schedule",
    );
    expect(healthText({ kind: "schedule", health: "none" }, today, L)).toBe(
      "—",
    );
  });
  test("worst first: Red and late, then Yellow, then Green", () => {
    const r = (rag: "Green" | "Yellow" | "Red") =>
      healthRank({ kind: "reported", rag, month: "2026-11" });
    expect(r("Red")).toBeLessThan(r("Yellow"));
    expect(r("Yellow")).toBeLessThan(r("Green"));
    expect(healthRank({ kind: "schedule", health: "late" })).toBe(r("Red"));
    expect(healthRank({ kind: "schedule", health: "due-soon" })).toBe(
      r("Yellow"),
    );
    expect(healthRank({ kind: "schedule", health: "none" })).toBeGreaterThan(
      healthRank({ kind: "schedule", health: "done" }),
    );
  });
});
