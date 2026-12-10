import type { DbContext } from "@speel/core";
import { Risk } from "../../entities/Risk";

/** Local midnight today: the closed date a Close starts from. */
export const startOfToday = (now = new Date()): Date =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate());

/** What a Close writes: the closed date, plus any required field the risk was missing. */
export type ClosePatch = Partial<
  Pick<Risk, "Title" | "Likelihood" | "Impact">
> & {
  ClosedDate: Date | null;
};

/**
 * Closes a risk on `patch.ClosedDate` (also writing whatever else `patch` carries), through a
 * scope of its own, so a close that fails leaves nothing pending on the shared context. Throws
 * if the risk is gone.
 */
export async function closeRiskAsync(
  db: DbContext,
  riskId: number,
  patch: ClosePatch,
): Promise<void> {
  const scope = db.createScope();
  const risk = await scope.set(Risk).findAsync(riskId);
  if (!risk) throw new Error("This risk no longer exists.");
  Object.assign(risk, patch);
  risk.IsOpen = false;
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
