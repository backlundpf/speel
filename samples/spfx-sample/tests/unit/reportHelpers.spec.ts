import { test, expect } from "@playwright/test";
import { buildReport } from "../../src/app/reports/buildReport";
import { submissionProgress } from "../../src/app/reports/progress";
import {
  canFinalise,
  canReopen,
  defaultMonth,
  offeredMonths,
  reportState,
  showsSnapshot,
  type MonthReportState,
} from "../../src/app/reports/reportMonths";
import {
  checkReportSize,
  oversizedMessage,
} from "../../src/app/reports/reportSize";
import {
  reportColumns,
  snapshotFromStored,
} from "../../src/app/reports/storedSnapshot";
import type { ReportSnapshot } from "../../src/app/reports/reportTypes";
import { input } from "./reportData";

const snapshot = (): ReportSnapshot => buildReport(input, "2026-11", null);

test.describe("size budget", () => {
  test("a normal month fits", () => {
    expect(checkReportSize(snapshot())).toBeNull();
  });
  test("hundreds of long risks overflow the risk register", () => {
    const s = snapshot();
    const big = {
      ...s,
      sections: {
        ...s.sections,
        risks: Array.from({ length: 400 }, (_, i) => ({
          ...s.sections.risks[0]!,
          RiskId: `R-${i}`,
          Description: "x".repeat(200),
        })),
      },
    };
    const o = checkReportSize(big);
    expect(o?.section).toBe("Risk register");
    expect(o!.length).toBeGreaterThan(60_000);
  });
  test("one long project page names the project", () => {
    const s = snapshot();
    const big = {
      ...s,
      sections: {
        ...s.sections,
        projects: [
          { ...s.sections.projects[0]!, Progress: "x".repeat(61_000) },
        ],
      },
    };
    expect(checkReportSize(big)?.section).toBe("Project detail: Alpha");
  });
  test("the message names the section and both numbers", () => {
    expect(oversizedMessage({ section: "Risk register", length: 61_234 })).toBe(
      "Risk register is too large to store (61,234 characters; the limit is 60,000). Nothing was finalised.",
    );
  });
});

test.describe("months offered", () => {
  const today = new Date(2026, 11, 9);
  const reports = [
    { Month: "2026-09", State: "Finalised" },
    { Month: "2026-11", State: "Reopened" },
    { Month: "2025-12", State: "Finalised" },
  ];
  test("report months, open months and the last six, newest first", () => {
    expect(offeredMonths(today, reports)).toEqual([
      "2026-12",
      "2026-11",
      "2026-10",
      "2026-09",
      "2026-08",
      "2026-07",
      "2026-06",
      "2025-12",
    ]);
  });
  test("a malformed month on a report is not offered", () => {
    expect(
      offeredMonths(today, [{ Month: "bogus", State: "Finalised" }]),
    ).not.toContain("bogus");
  });
  test("in January the months reach back into last year", () => {
    expect(offeredMonths(new Date(2027, 0, 3), [])).toEqual([
      "2027-01",
      "2026-12",
      "2026-11",
      "2026-10",
      "2026-09",
      "2026-08",
      "2026-07",
    ]);
  });
  test("the default is the newest open month", () => {
    expect(defaultMonth(today, reports)).toBe("2026-12");
    expect(
      defaultMonth(today, [
        { Month: "2026-12", State: "Finalised" },
        { Month: "2026-11", State: "Finalised" },
      ]),
    ).toBe("2026-12");
    expect(
      defaultMonth(today, [{ Month: "2026-12", State: "Finalised" }]),
    ).toBe("2026-11");
  });
});

test.describe("report state", () => {
  const open = ["2026-12", "2026-11"];
  test("with no report: Open in an open month, else Not finalised", () => {
    expect(reportState("2026-12", null, open)).toBe("Open");
    expect(reportState("2026-08", null, open)).toBe("Not finalised");
  });
  test("a report's own state", () => {
    expect(reportState("2026-08", { State: "Reopened" }, open)).toBe(
      "Reopened",
    );
    expect(reportState("2026-11", { State: "Finalising" }, open)).toBe(
      "Finalising",
    );
  });
  test("who may finalise, reopen, or show the snapshot", () => {
    const all: MonthReportState[] = [
      "Open",
      "Reopened",
      "Finalising",
      "Finalised",
      "Not finalised",
    ];
    expect(all.filter(canFinalise)).toEqual(["Open", "Reopened", "Finalising"]);
    expect(all.filter(canReopen)).toEqual(["Finalising", "Finalised"]);
    expect(all.filter(showsSnapshot)).toEqual(["Finalised"]);
  });
});

test.describe("submission progress", () => {
  test("open projects by title, with how each stands", () => {
    const p = submissionProgress(input, "2026-11");
    expect(p.rows.map((r) => [r.title, r.state])).toEqual([
      ["Alpha", "Submitted"],
      ["Beta", "Draft"],
      ["Delta", "Locked"],
    ]);
    expect(p.rows[0]!.projectId).toBe(1);
    expect(p.submitted).toBe(2);
    expect(p.total).toBe(3);
    expect(p.missing).toEqual(["Beta"]);
  });
  test("a project with no status reads None", () => {
    expect(
      submissionProgress(input, "2026-12").rows.map((r) => r.state),
    ).toEqual(["None", "None", "None"]);
  });
});

test.describe("stored snapshot", () => {
  test("the columns and entries round-trip", () => {
    const s = snapshot();
    const entries = [...s.sections.projects]
      .reverse()
      .map((Entry) => ({ Entry }));
    expect(
      snapshotFromStored({ Month: "2026-11", ...reportColumns(s) }, entries),
    ).toEqual(s);
  });
  test("empty columns read as empty sections", () => {
    const r = snapshotFromStored(
      {
        Month: "2026-11",
        Summary: null,
        Risks: null,
        Mitigations: null,
        Milestones: null,
        Tasks: null,
      },
      [{ Entry: null }],
    );
    expect(r.sections.risks).toEqual([]);
    expect(r.sections.projects).toEqual([]);
    expect(r.sections.summary.ActiveProjects).toBe(0);
    expect(r.generatedAt).toEqual(new Date(0));
    expect(r.month).toBe("2026-11");
  });
});
