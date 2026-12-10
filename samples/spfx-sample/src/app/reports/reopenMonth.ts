import { EntityState, type DbContext } from "@speel/core";
import { ProjectStatus } from "../../entities/ProjectStatus";
import { monthReport } from "./finaliseMonth";

/**
 * Reopens `month`, through a scope of its own: its Locked statuses go back to Submitted,
 * then its report to Reopened. The statuses go first, in a save of their own: a failure
 * there leaves the month Finalised, so Reopen is still offered and finishes the job. The
 * stored pack stays until a new finalise replaces it, but a reopened month shows live.
 * Throws when the month has no report.
 */
export async function reopenMonthAsync(
  db: DbContext,
  month: string,
): Promise<void> {
  const scope = db.createScope();
  const report = await monthReport(scope, month);
  if (!report) throw new Error("This month has no report to reopen.");
  const locked = await scope
    .set(ProjectStatus)
    .where((s) => s.Month.eq(month))
    .where((s) => s.State.eq("Locked"))
    .toArrayAsync();
  for (const s of locked) s.State = "Submitted";
  if (locked.length > 0) await scope.saveChangesAsync();
  report.State = "Reopened";
  await scope.saveChangesAsync();
}

/**
 * Re-reads the month's statuses the app already holds. Finalise and reopen write through a
 * scope, which never refreshes the app's context: without this, a Status tab opened earlier
 * would go on showing a status as it was before the lock (or the unlock). Unsaved edits are
 * left alone; a status gone since is skipped.
 */
export async function refreshMonthStatuses(
  db: DbContext,
  month: string,
): Promise<void> {
  const held = db.changeTracker
    .entries(ProjectStatus)
    .filter(
      (e) => e.state === EntityState.Unchanged && e.entity.Month === month,
    );
  await Promise.all(held.map((e) => e.reload().catch(() => undefined)));
}
