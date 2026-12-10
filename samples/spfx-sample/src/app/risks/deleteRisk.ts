import type { DbContext } from "@speel/core";
import { Risk } from "../../entities/Risk";
import { Mitigation } from "../../entities/Mitigation";

/**
 * Stages the removal of a risk after deleting its mitigations. A SharePoint batch is not a
 * transaction, so the mitigations save first: one that cannot be deleted keeps its risk, and
 * nothing is left pointing at a deleted risk. The caller's save deletes the risk.
 */
export async function deleteRiskAsync(
  scope: DbContext,
  riskId: number,
): Promise<void> {
  const risk = await scope.set(Risk).findAsync(riskId);
  if (!risk) return; // already gone
  const mitigations = await scope
    .set(Mitigation)
    .where((m) => m.RiskId.eq(riskId))
    .toArrayAsync();
  for (const m of mitigations) scope.set(Mitigation).remove(m);
  if (scope.changeTracker.hasChanges()) await scope.saveChangesAsync(); // throws on any failure
  scope.set(Risk).remove(risk);
}
