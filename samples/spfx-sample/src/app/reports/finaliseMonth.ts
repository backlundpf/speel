import type { DbContext } from "@speel/core";
import { MonthlyReport } from "../../entities/MonthlyReport";
import { ProjectStatus } from "../../entities/ProjectStatus";
import { ReportProject } from "../../entities/ReportProject";
import { buildReport } from "./buildReport";
import { loadPreviousReport, loadReportInput } from "./loadReport";
import {
  checkReportSize,
  oversizedMessage,
  type OversizedColumn,
} from "./reportSize";
import { reportColumns } from "./storedSnapshot";

/** A section too large for its column: finalise stopped before writing anything. */
export class OversizedReportError extends Error {
  public constructor(public readonly column: OversizedColumn) {
    super(oversizedMessage(column));
    this.name = "OversizedReportError";
  }
}

/** The month's report, tracked through `scope`: the first made, if two were. */
export async function monthReport(
  scope: DbContext,
  month: string,
): Promise<MonthlyReport | null> {
  const rows = await scope
    .set(MonthlyReport)
    .where((r) => r.Month.eq(month))
    .toArrayAsync();
  return rows.reduce<MonthlyReport | null>(
    (best, r) =>
      !best || (r.Id ?? Infinity) < (best.Id ?? Infinity) ? r : best,
    null,
  );
}

/**
 * Finalises `month`, through a scope of its own, from freshly read data:
 *
 * 1. the month's report is written as Finalising, with its section columns;
 * 2. its project rows are replaced, and the statuses the pack was built from are locked
 *    (one submitted after the pack was read stays Submitted: it is not in the pack);
 * 3. the report becomes Finalised, by whom and when.
 *
 * A failure after step 1 leaves Finalising, which every screen shows as not done; running
 * this again finishes it (it rebuilds and replaces). A month finalised elsewhere meanwhile
 * is left alone ("already"). A section too large to store throws before anything is
 * written.
 */
export async function finaliseMonthAsync(
  db: DbContext,
  month: string,
  by: { userId: number | null },
  now: Date = new Date(),
): Promise<"finalised" | "already"> {
  const scope = db.createScope();
  const existing = await monthReport(scope, month);
  if (existing?.State === "Finalised") return "already";

  const [input, previous] = await Promise.all([
    loadReportInput(scope, month, now),
    loadPreviousReport(scope, month),
  ]);
  const snapshot = buildReport(input, month, previous);
  const oversized = checkReportSize(snapshot);
  if (oversized) throw new OversizedReportError(oversized);

  // 1. Finalising, with the sections: from here on a failure is visible.
  const report = existing ?? new MonthlyReport();
  Object.assign(report, {
    Title: `Report ${month}`,
    Month: month,
    State: "Finalising",
    ...reportColumns(snapshot),
  });
  if (!existing) scope.set(MonthlyReport).add(report);
  await scope.saveChangesAsync();
  const reportId = report.Id ?? 0;

  // 2. The project rows, replaced; the submitted statuses, locked.
  const old = await scope
    .set(ReportProject)
    .where((e) => e.ReportId.eq(reportId))
    .toArrayAsync();
  for (const e of old) scope.set(ReportProject).remove(e);
  for (const p of snapshot.sections.projects)
    scope.set(ReportProject).add(
      Object.assign(new ReportProject(), {
        Title: p.Title,
        ProjectId: p.ProjectId,
        ReportId: reportId,
        Entry: p,
      }),
    );
  const frozen = new Set(
    input.statuses.filter((s) => s.State === "Submitted").map((s) => s.Id),
  );
  const submitted = await scope
    .set(ProjectStatus)
    .where((s) => s.Month.eq(month))
    .where((s) => s.State.eq("Submitted"))
    .toArrayAsync();
  for (const s of submitted) if (frozen.has(s.Id)) s.State = "Locked";
  // hasChanges() sees adds and removes; a changed property only once changes are detected.
  scope.changeTracker.detectChanges();
  if (scope.changeTracker.hasChanges()) await scope.saveChangesAsync();

  // 3. Final.
  report.State = "Finalised";
  report.FinalisedById = by.userId;
  report.FinalisedAt = now;
  await scope.saveChangesAsync();
  return "finalised";
}
