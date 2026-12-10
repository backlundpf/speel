import type { DbContext } from "@speel/core";
import { Project } from "../../entities/Project";
import { ProjectStatus } from "../../entities/ProjectStatus";
import { Risk } from "../../entities/Risk";
import { Mitigation } from "../../entities/Mitigation";
import { Milestone } from "../../entities/Milestone";
import { Tasks } from "../../entities/Tasks";
import { MonthlyReport } from "../../entities/MonthlyReport";
import { ReportProject } from "../../entities/ReportProject";
import { isMonthKey } from "../status/months";
import type {
  PreviousReport,
  ReportInput,
  ReportSnapshot,
} from "./reportTypes";
import { snapshotFromStored } from "./storedSnapshot";

// Every read is fresh from the lists (no tracking, no cache) and goes through the context it
// is handed, so a scope reads through itself. Whole lists at the sample's scale: the builder
// filters.

/** What the builder reads for `month`: every project, risk, mitigation and task, the
 *  significant milestones, and the month's statuses. */
export async function loadReportInput(
  db: DbContext,
  month: string,
  now: Date,
): Promise<ReportInput> {
  const [projects, statuses, risks, mitigations, milestones, tasks] =
    await Promise.all([
      db
        .set(Project)
        .asNoTracking()
        .include((p) => p.Owner)
        .toArrayAsync(),
      db
        .set(ProjectStatus)
        .asNoTracking()
        .where((s) => s.Month.eq(month))
        .toArrayAsync(),
      db
        .set(Risk)
        .asNoTracking()
        .include((r) => r.Owner)
        .toArrayAsync(),
      db
        .set(Mitigation)
        .asNoTracking()
        .include((m) => m.Owner)
        .toArrayAsync(),
      db
        .set(Milestone)
        .asNoTracking()
        .where((m) => m.Significant.isTrue())
        .toArrayAsync(),
      db
        .set(Tasks)
        .asNoTracking()
        .include((t) => t.AssignedTo)
        .toArrayAsync(),
    ]);
  return { now, projects, statuses, risks, mitigations, milestones, tasks };
}

/** The newest finalised report before `month`, for risk trend; null with none. Every
 *  finalised report is read and picked here (a month is text: no `lt` on it). */
export async function loadPreviousReport(
  db: DbContext,
  month: string,
): Promise<PreviousReport> {
  const finalised = await db
    .set(MonthlyReport)
    .asNoTracking()
    .where((r) => r.State.eq("Finalised"))
    .toArrayAsync();
  let best: MonthlyReport | null = null;
  for (const r of finalised)
    if (
      isMonthKey(r.Month) &&
      r.Month < month &&
      (!best || r.Month > (best.Month ?? ""))
    )
      best = r;
  return best ? { sections: { risks: best.Risks ?? [] } } : null;
}

/** A finalised month's pack, from what was stored: never a live row. */
export async function loadStoredSnapshot(
  db: DbContext,
  report: MonthlyReport,
): Promise<ReportSnapshot> {
  const reportId = report.Id ?? 0;
  const entries = await db
    .set(ReportProject)
    .asNoTracking()
    .where((e) => e.ReportId.eq(reportId))
    .toArrayAsync();
  return snapshotFromStored(report, entries);
}
