import { test, expect } from "@playwright/test";
import { buildReport } from "../../src/app/reports/buildReport";
import type {
  PreviousReport,
  ReportInput,
} from "../../src/app/reports/reportTypes";

// Month 2026-11 judged on Dec 9: as of Nov 30, the month's last day.
const NOW = new Date(2026, 11, 9, 12);
const d = (y: number, m: number, day: number): Date => new Date(y, m - 1, day);
const person = (Title: string) => ({ Title });

const projects: ReportInput["projects"] = [
  {
    Id: 1,
    Title: "Alpha",
    Status: "Active",
    Objective: "Ship alpha",
    Owner: person("Avery Park"),
  },
  { Id: 2, Title: "Beta", Status: "On Hold", Objective: null, Owner: null },
  { Id: 3, Title: "Gamma", Status: "Complete", Objective: null, Owner: null },
  { Id: 4, Title: "Delta", Status: "Planning", Objective: null, Owner: null },
];

const statuses: ReportInput["statuses"] = [
  {
    Id: 1,
    ProjectId: 1,
    Month: "2026-11",
    State: "Submitted",
    Rag: "Green",
    PercentComplete: 40,
    KeyUpdate: "On plan",
    Progress: "Built the thing",
    Issues: "None",
    NextSteps: "Ship it",
  },
  { Id: 2, ProjectId: 2, Month: "2026-11", State: "Draft", Rag: "Red" },
  {
    Id: 3,
    ProjectId: 4,
    Month: "2026-11",
    State: "Locked",
    Rag: "Yellow",
    PercentComplete: 10,
    KeyUpdate: "Slipping",
  },
  { Id: 4, ProjectId: 3, Month: "2026-11", State: "Submitted", Rag: "Green" },
  { Id: 5, ProjectId: 1, Month: "2026-10", State: "Submitted", Rag: "Red" },
];

const risk = (
  Id: number,
  ProjectId: number,
  Likelihood: string,
  Impact: string,
  closed: Date | null = null,
) => ({
  Id,
  ProjectId,
  Likelihood,
  Impact,
  Title: `Risk ${Id}`,
  Description: null,
  IsOpen: closed === null,
  ClosedDate: closed,
  Owner: person(`Owner ${Id}`),
});

const risks: ReportInput["risks"] = [
  risk(1, 1, "High", "High"),
  risk(2, 1, "Medium", "Low"),
  risk(3, 1, "Low", "High", d(2026, 11, 15)),
  risk(4, 1, "High", "Medium", d(2026, 10, 20)),
  risk(5, 3, "High", "High"),
  risk(6, 2, "Medium", "Medium"),
];

const mitigations: ReportInput["mitigations"] = [
  {
    RiskId: 1,
    Strategy: "Reduce",
    ActionPlan: "m1",
    Owner: null,
    DueDate: null,
    Status: "Done",
  },
  {
    RiskId: 1,
    Strategy: "Reduce",
    ActionPlan: "m2",
    Owner: null,
    DueDate: d(2026, 11, 20),
    Status: "In progress",
  },
  {
    RiskId: 4,
    Strategy: "Avoid",
    ActionPlan: "m3",
    Owner: null,
    DueDate: null,
    Status: "Not started",
  },
  {
    RiskId: 6,
    Strategy: "Accept",
    ActionPlan: "m4",
    Owner: null,
    DueDate: null,
    Status: "Not started",
  },
];

const ms = (
  Title: string,
  ProjectId: number,
  Status: string,
  dates: { planned?: Date; actual?: Date; forecast?: Date },
  Significant = true,
) => ({
  Title,
  ProjectId,
  Status,
  PlannedDate: dates.planned ?? null,
  ForecastDate: dates.forecast ?? null,
  ActualDate: dates.actual ?? null,
  Significant,
});

const milestones: ReportInput["milestones"] = [
  ms("ms1", 1, "Complete", { actual: d(2026, 11, 10) }),
  ms("ms2", 1, "Complete", { actual: d(2026, 10, 5) }),
  ms("ms3", 1, "At Risk", { planned: d(2026, 11, 25) }),
  ms("ms4", 2, "Planned", { planned: d(2027, 2, 15) }),
  ms("ms5", 2, "Planned", { planned: d(2027, 3, 15) }),
  ms("ms6", 1, "Planned", { planned: d(2026, 12, 1) }, false),
  ms("ms7", 3, "Complete", { actual: d(2026, 11, 12) }),
];

const task = (
  Title: string,
  ProjectId: number,
  Status: string,
  DueDate: Date | null,
) => ({ Title, ProjectId, Status, DueDate, AssignedTo: person("Sam Lee") });

const tasks: ReportInput["tasks"] = [
  task("t1", 1, "To Do", d(2026, 12, 3)),
  task("t2", 1, "Done", d(2026, 12, 4)),
  task("t3", 1, "In Progress", d(2027, 1, 2)),
  task("t4", 3, "To Do", d(2026, 12, 5)),
  task("t5", 2, "Blocked", d(2026, 12, 31)),
  task("t6", 1, "To Do", null),
];

const input: ReportInput = {
  now: NOW,
  projects,
  statuses,
  risks,
  mitigations,
  milestones,
  tasks,
};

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
