// Pure, no speel imports and no clock of its own (`input.now`): the one function that makes a
// month's pack, for the live preview and the frozen snapshot alike.
import { isSubmittedState } from "../../entities/statusValues";
import { isOpenProject } from "../projects/openProjects";
import { byRating, mitigationState, rating, riskId } from "../risks/rating";
import { addMonths, monthKey } from "../status/months";
import { statusFor } from "../status/statusRules";
import type {
  PreviousReport,
  ReportInput,
  ReportMilestoneData,
  ReportMitigationData,
  ReportProjectData,
  ReportRiskData,
  ReportSnapshot,
  ReportTaskData,
  Trend,
} from "./reportTypes";

export const NO_STATUS = "No status submitted";

const dayNumber = (d: Date): number =>
  Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);

const lastDayOf = (month: string): Date =>
  new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0);

const name = (p: { Title?: string | null } | null): string | null =>
  p?.Title ?? null;

const time = (d: Date | null): number =>
  d ? d.getTime() : Number.POSITIVE_INFINITY;

function trendOf(
  id: string,
  score: number | null,
  previous: PreviousReport,
): Trend {
  if (!previous) return "—";
  const before = previous.sections.risks.find((r) => r.RiskId === id);
  if (!before) return "New";
  const now = score ?? 0;
  const then = before.Score ?? 0;
  return now > then ? "Up" : now < then ? "Down" : "Same";
}

/**
 * A month's report from plain rows. Sections 5 and 6 are judged as of the month's last day, or
 * today while the month is still running; section 7 is the month after.
 */
export function buildReport(
  input: ReportInput,
  month: string,
  previous: PreviousReport,
): ReportSnapshot {
  const end = lastDayOf(month);
  const asOf = input.now < end ? input.now : end;
  const asOfDay = dayNumber(asOf);
  const windowEnd = dayNumber(lastDayOf(addMonths(month, 3)));
  const nextMonth = addMonths(month, 1);

  const open = input.projects
    .filter((p) => p.Id !== undefined && isOpenProject(p.Status))
    .slice()
    .sort((a, b) => (a.Title ?? "").localeCompare(b.Title ?? ""));
  const titleOf = new Map(open.map((p) => [p.Id!, p.Title]));
  const onOpen = (id: number | null): boolean => id !== null && titleOf.has(id);

  // 2 (and 3): one entry per open project.
  const projects: ReportProjectData[] = open.map((p) => {
    const s = statusFor(
      input.statuses.filter((r) => r.ProjectId === p.Id),
      month,
    );
    const submitted = !!s && isSubmittedState(s.State);
    return {
      ProjectId: p.Id!,
      Title: p.Title ?? "(Untitled project)",
      Owner: name(p.Owner),
      Rag: submitted ? s.Rag : null,
      PercentComplete: submitted ? (s.PercentComplete ?? null) : null,
      KeyUpdate: submitted ? (s.KeyUpdate ?? "") : NO_STATUS,
      Objective: p.Objective,
      Progress: submitted ? (s.Progress ?? "") : NO_STATUS,
      Issues: submitted ? (s.Issues ?? "") : NO_STATUS,
      NextSteps: submitted ? (s.NextSteps ?? "") : NO_STATUS,
      Submitted: submitted,
    };
  });

  // 4: the risks open at the month's end (those closed since read Open), and those closed
  // in the month, on open projects.
  const closedIn = (r: (typeof input.risks)[number]): string | null =>
    r.IsOpen === false && r.ClosedDate !== null ? monthKey(r.ClosedDate) : null;
  const openAtEnd = (r: (typeof input.risks)[number]): boolean =>
    r.IsOpen !== false || (closedIn(r) ?? "") > month;
  const reported = input.risks
    .filter(
      (r) =>
        r.Id !== undefined &&
        onOpen(r.ProjectId) &&
        (openAtEnd(r) || closedIn(r) === month),
    )
    .slice()
    .sort(byRating);
  const risks: ReportRiskData[] = reported.map((r) => {
    const id = riskId(r.Id!);
    const rated = rating(r.Likelihood, r.Impact);
    return {
      RiskId: id,
      Title: r.Title,
      Description: r.Description,
      Project: titleOf.get(r.ProjectId!) ?? null,
      Likelihood: r.Likelihood,
      Impact: r.Impact,
      Score: rated?.score ?? null,
      Rating: rated?.band ?? null,
      Owner: name(r.Owner),
      Trend: trendOf(id, rated?.score ?? null, previous),
      State: openAtEnd(r) ? "Open" : "Closed",
    };
  });

  // 5: those risks' mitigations, in risk order, then by due date (undated last).
  const mitigations: ReportMitigationData[] = reported.flatMap((r) =>
    input.mitigations
      .filter((m) => m.RiskId === r.Id)
      .slice()
      .sort((a, b) => time(a.DueDate) - time(b.DueDate))
      .map((m) => ({
        RiskId: riskId(r.Id!),
        Strategy: m.Strategy,
        ActionPlan: m.ActionPlan,
        Owner: name(m.Owner),
        DueDate: m.DueDate,
        Status: mitigationState(m, asOf),
      })),
  );

  // 6: significant milestones complete in the month, overdue, or due through month + 3.
  const milestones: ReportMilestoneData[] = input.milestones
    .flatMap((m) => {
      if (!m.Significant || !onOpen(m.ProjectId)) return [];
      const date = m.ActualDate ?? m.ForecastDate ?? m.PlannedDate;
      if (!date) return [];
      let status: string;
      if (m.Status === "Complete") {
        if (!m.ActualDate || monthKey(m.ActualDate) !== month) return [];
        status = "Complete";
      } else if (dayNumber(date) < asOfDay) status = "Overdue";
      else if (dayNumber(date) <= windowEnd) status = m.Status ?? "Planned";
      else return [];
      return [{ m, date, status }];
    })
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .map(({ m, status }) => ({
      Title: m.Title,
      Project: titleOf.get(m.ProjectId!) ?? null,
      PlannedDate: m.PlannedDate,
      ActualOrForecast: m.ActualDate ?? m.ForecastDate,
      Status: status,
    }));

  // 7: tasks not done, on open projects, due next month.
  const tasks: ReportTaskData[] = input.tasks
    .filter(
      (t) =>
        t.Status !== "Done" &&
        onOpen(t.ProjectId) &&
        t.DueDate !== null &&
        monthKey(t.DueDate) === nextMonth,
    )
    .slice()
    .sort((a, b) => time(a.DueDate) - time(b.DueDate))
    .map((t) => ({
      Title: t.Title,
      Project: titleOf.get(t.ProjectId!) ?? null,
      AssignedTo: name(t.AssignedTo),
      DueDate: t.DueDate,
      Status: t.Status,
    }));

  const rag = (v: string): number =>
    projects.filter((p) => p.Submitted && p.Rag === v).length;
  return {
    version: 1,
    month,
    generatedAt: input.now,
    sections: {
      summary: {
        Version: 1,
        GeneratedAt: input.now,
        ActiveProjects: projects.length,
        OnTrack: rag("Green"),
        AtRisk: rag("Yellow"),
        OffTrack: rag("Red"),
        NoStatus: projects.filter((p) => !p.Submitted).length,
        OpenHighRisks: risks.filter(
          (r) => r.State === "Open" && r.Rating === "High",
        ).length,
        MilestonesCompleted: milestones.filter((m) => m.Status === "Complete")
          .length,
      },
      projects,
      risks,
      mitigations,
      milestones,
      tasks,
    },
  };
}
