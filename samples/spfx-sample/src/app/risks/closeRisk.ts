import type { DbContext } from "@speel/core";
import { Risk } from "../../entities/Risk";

/** Local midnight today: the closed date a Close starts from. */
export const startOfToday = (now = new Date()): Date =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate());

/**
 * Closes a risk on `closedDate`, through a scope of its own, so a close that fails leaves
 * nothing pending on the shared context. Throws if the risk is gone.
 */
export async function closeRiskAsync(
  db: DbContext,
  riskId: number,
  closedDate: Date | null,
): Promise<void> {
  const scope = db.createScope();
  const risk = await scope.set(Risk).findAsync(riskId);
  if (!risk) throw new Error("This risk no longer exists.");
  risk.IsOpen = false;
  risk.ClosedDate = closedDate;
  await scope.saveChangesAsync();
}

/**
 * Reopens a risk — open again, no closed date — through a scope of its own, so a reopen that
 * fails leaves nothing pending on the shared context. Throws if the risk is gone.
 */
export async function reopenRiskAsync(
  db: DbContext,
  riskId: number,
): Promise<void> {
  const scope = db.createScope();
  const risk = await scope.set(Risk).findAsync(riskId);
  if (!risk) throw new Error("This risk no longer exists.");
  risk.IsOpen = true;
  risk.ClosedDate = null;
  await scope.saveChangesAsync();
}
