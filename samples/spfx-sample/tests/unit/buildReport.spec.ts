import { test, expect } from "@playwright/test";
import { buildReport } from "../../src/app/reports/buildReport";
import type {
  PreviousReport,
  ReportInput,
} from "../../src/app/reports/reportTypes";
import { NOW, d, input, ms, risk, task } from "./reportData";

const build = (prev: PreviousReport = null, i = input, month = "2026-11") =>
  buildReport(i, month, prev);

test.describe("section 2, project summaries", () => {
  test("open projects only, by title", () => {
    expect(build().sections.projects.map((p) => p.Title)).toEqual([
      "Alpha",
      "Beta",
      "Delta",
    ]);
  });
  test("a submitted status gives its RAG, % complete and key update", () => {
    const alpha = build().sections.projects[0]!;
    expect(alpha).toMatchObject({
      ProjectId: 1,
      Rag: "Green",
      PercentComplete: 40,
      KeyUpdate: "On plan",
      Owner: "Avery Park",
      Objective: "Ship alpha",
      Progress: "Built the thing",
      Issues: "None",
      NextSteps: "Ship it",
      Submitted: true,
    });
  });
  test("a draft is not a submission", () => {
    expect(build().sections.projects[1]).toMatchObject({
      Title: "Beta",
      Rag: null,
      PercentComplete: null,
      KeyUpdate: "No status submitted",
      Progress: "No status submitted",
      Issues: "No status submitted",
      NextSteps: "No status submitted",
      Submitted: false,
    });
  });
  test("a locked status counts as submitted", () => {
    expect(build().sections.projects[2]).toMatchObject({
      Title: "Delta",
      Rag: "Yellow",
      PercentComplete: 10,
      KeyUpdate: "Slipping",
      Submitted: true,
    });
  });
});

test.describe("section 4, risk register", () => {
  test("open risks and those closed in the month, on open projects, by rating", () => {
    const r = build().sections.risks;
    expect(r.map((x) => x.RiskId)).toEqual(["R-01", "R-06", "R-03", "R-02"]);
    expect(r.find((x) => x.RiskId === "R-03")!.State).toBe("Closed");
    expect(r[0]).toMatchObject({
      Score: 9,
      Rating: "High",
      Project: "Alpha",
      Owner: "Owner 1",
      State: "Open",
      Title: "Risk 1",
    });
  });
  test("a risk closed after the month was open in it, and reads Open", () => {
    const closedLater = risk(7, 1, "Low", "Low", d(2026, 12, 2));
    const r = build(null, {
      ...input,
      risks: [...input.risks, closedLater],
    }).sections.risks;
    expect(r.find((x) => x.RiskId === "R-07")?.State).toBe("Open");
  });
  test("trend against the previous finalised month", () => {
    const prev: PreviousReport = {
      sections: {
        risks: [
          { RiskId: "R-01", Score: 6 },
          { RiskId: "R-06", Score: 4 },
          { RiskId: "R-02", Score: 4 },
          // Its project was deleted since: no error, no row.
          { RiskId: "R-99", Score: 9 },
        ],
      },
    };
    const trend = Object.fromEntries(
      build(prev).sections.risks.map((r) => [r.RiskId, r.Trend]),
    );
    expect(trend).toEqual({
      "R-01": "Up",
      "R-06": "Same",
      "R-03": "New",
      "R-02": "Down",
    });
  });
  test("no previous month reads —", () => {
    expect(new Set(build(null).sections.risks.map((r) => r.Trend))).toEqual(
      new Set(["—"]),
    );
  });
});

test.describe("section 5, mitigation strategies", () => {
  test("the section-4 risks' mitigations, in risk order then by due date", () => {
    const m = build().sections.mitigations;
    expect(m.map((x) => x.RiskId)).toEqual(["R-01", "R-01", "R-06"]);
    expect(m.map((x) => x.ActionPlan)).toEqual(["m2", "m1", "m4"]);
    expect(m[0]!.Status).toBe("Overdue");
    expect(m[1]!.Status).toBe("Done");
  });
});

test.describe("section 6, significant milestones", () => {
  test("complete in the month, overdue, or due through month + 3", () => {
    const m = build().sections.milestones;
    expect(m.map((x) => x.Title)).toEqual(["ms1", "ms3", "ms4"]);
    expect(m[1]!.Status).toBe("Overdue");
    expect(m[0]!.Status).toBe("Complete");
    expect(m[0]!.ActualOrForecast).toEqual(d(2026, 11, 10));
    expect(m[2]).toMatchObject({ Status: "Planned", Project: "Beta" });
  });
});

test.describe("section 7, upcoming tasks", () => {
  test("not done, on open projects, due next month, by due date", () => {
    const t = build().sections.tasks;
    expect(t.map((x) => x.Title)).toEqual(["t1", "t5"]);
    expect(t[0]).toMatchObject({ Project: "Alpha", AssignedTo: "Sam Lee" });
  });
});

test.describe("section 1, executive summary", () => {
  test("counts agree with sections 2, 4 and 6", () => {
    const s = build().sections;
    expect(s.summary).toEqual({
      Version: 1,
      GeneratedAt: NOW,
      ActiveProjects: 3,
      OnTrack: 1,
      AtRisk: 1,
      OffTrack: 0,
      NoStatus: 1,
      OpenHighRisks: 1,
      MilestonesCompleted: 1,
    });
    expect(s.summary.MilestonesCompleted).toBe(
      s.milestones.filter((m) => m.Status === "Complete").length,
    );
    const { OnTrack, AtRisk, OffTrack, NoStatus } = s.summary;
    expect(OnTrack + AtRisk + OffTrack + NoStatus).toBe(s.projects.length);
  });
  test("the snapshot carries its version, month and clock", () => {
    const r = build();
    expect(r.version).toBe(1);
    expect(r.month).toBe("2026-11");
    expect(r.generatedAt).toEqual(NOW);
  });
});

test.describe("the current month is judged at today", () => {
  const today = new Date(2026, 11, 9, 12);
  const current: ReportInput = {
    ...input,
    now: today,
    milestones: [
      ms("later", 1, "On Track", { planned: d(2026, 12, 20) }),
      ms("yesterday", 1, "On Track", { planned: d(2026, 12, 8) }),
    ],
    mitigations: [
      {
        RiskId: 1,
        Strategy: null,
        ActionPlan: "today",
        Owner: null,
        DueDate: d(2026, 12, 9),
        Status: "In progress",
      },
    ],
  };
  test("a milestone later this month keeps its status; an earlier one is overdue", () => {
    const m = build(null, current, "2026-12").sections.milestones;
    expect(m.map((x) => [x.Title, x.Status])).toEqual([
      ["yesterday", "Overdue"],
      ["later", "On Track"],
    ]);
  });
  test("a mitigation due today is not overdue", () => {
    expect(
      build(null, current, "2026-12").sections.mitigations[0]!.Status,
    ).toBe("In progress");
  });
});

test.describe("the year boundary", () => {
  test("December's upcoming tasks are January's", () => {
    const dec: ReportInput = {
      ...input,
      tasks: [
        task("jan", 1, "To Do", d(2027, 1, 15)),
        task("dec", 1, "To Do", d(2026, 12, 20)),
      ],
    };
    expect(
      build(null, dec, "2026-12").sections.tasks.map((t) => t.Title),
    ).toEqual(["jan"]);
  });
});

test.describe("purity", () => {
  test("same input, same report; the input is left alone", () => {
    const before = structuredClone(input);
    const a = build();
    const b = build();
    expect(a).toEqual(b);
    expect(input).toEqual(before);
  });
});
