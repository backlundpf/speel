// The monthly report's test data, shared by the builder's and the helpers' unit tests.
import type { ReportInput } from "../../src/app/reports/reportTypes";

// Month 2026-11 judged on Dec 9: as of Nov 30, the month's last day.
export const NOW = new Date(2026, 11, 9, 12);
export const d = (y: number, m: number, day: number): Date =>
  new Date(y, m - 1, day);
export const person = (Title: string) => ({ Title });

export const projects: ReportInput["projects"] = [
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

export const statuses: ReportInput["statuses"] = [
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

export const risk = (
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

export const risks: ReportInput["risks"] = [
  risk(1, 1, "High", "High"),
  risk(2, 1, "Medium", "Low"),
  risk(3, 1, "Low", "High", d(2026, 11, 15)),
  risk(4, 1, "High", "Medium", d(2026, 10, 20)),
  risk(5, 3, "High", "High"),
  risk(6, 2, "Medium", "Medium"),
];

export const mitigations: ReportInput["mitigations"] = [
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

export const ms = (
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

export const milestones: ReportInput["milestones"] = [
  ms("ms1", 1, "Complete", { actual: d(2026, 11, 10) }),
  ms("ms2", 1, "Complete", { actual: d(2026, 10, 5) }),
  ms("ms3", 1, "At Risk", { planned: d(2026, 11, 25) }),
  ms("ms4", 2, "Planned", { planned: d(2027, 2, 15) }),
  ms("ms5", 2, "Planned", { planned: d(2027, 3, 15) }),
  ms("ms6", 1, "Planned", { planned: d(2026, 12, 1) }, false),
  ms("ms7", 3, "Complete", { actual: d(2026, 11, 12) }),
];

export const task = (
  Title: string,
  ProjectId: number,
  Status: string,
  DueDate: Date | null,
) => ({ Title, ProjectId, Status, DueDate, AssignedTo: person("Sam Lee") });

export const tasks: ReportInput["tasks"] = [
  task("t1", 1, "To Do", d(2026, 12, 3)),
  task("t2", 1, "Done", d(2026, 12, 4)),
  task("t3", 1, "In Progress", d(2027, 1, 2)),
  task("t4", 3, "To Do", d(2026, 12, 5)),
  task("t5", 2, "Blocked", d(2026, 12, 31)),
  task("t6", 1, "To Do", null),
];

export const input: ReportInput = {
  now: NOW,
  projects,
  statuses,
  risks,
  mitigations,
  milestones,
  tasks,
};
