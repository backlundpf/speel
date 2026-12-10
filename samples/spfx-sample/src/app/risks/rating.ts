// Plain data, no runtime speel imports: the risk rules, unit-tested on their own. Inputs are
// structural, so a report snapshot's plain rows work as well as entities.
import {
  MITIGATION_STATUSES,
  RISK_LEVELS,
  type MitigationStatus,
  type RiskLevel,
} from "../../entities/riskValues";
import { dueState } from "../projects/health";

export type RiskBand = "High" | "Medium" | "Low";

export interface Rating {
  /** Likelihood × Impact, H=3 M=2 L=1: 1, 2, 3, 4, 6 or 9. */
  score: number;
  band: RiskBand;
}

const WEIGHT: Record<RiskLevel, number> = { High: 3, Medium: 2, Low: 1 };

const isLevel = (v: unknown): v is RiskLevel =>
  (RISK_LEVELS as readonly unknown[]).includes(v);

/** A risk's rating, computed and never stored: 6–9 High, 3–4 Medium, 1–2 Low. Null when a
 *  level is missing or unknown. */
export function rating(
  likelihood: string | null | undefined,
  impact: string | null | undefined,
): Rating | null {
  if (!isLevel(likelihood) || !isLevel(impact)) return null;
  const score = WEIGHT[likelihood] * WEIGHT[impact];
  return { score, band: score >= 6 ? "High" : score >= 3 ? "Medium" : "Low" };
}

/** A risk's ID: R- and its list item id, at least two digits (R-01, R-112). */
export const riskId = (id: number): string =>
  `R-${String(id).padStart(2, "0")}`;

export interface RatedRow {
  Id?: number;
  Likelihood: string | null;
  Impact: string | null;
}

/** Highest rating first, unrated last; then the lower id (the older risk) first. */
export function byRating(a: RatedRow, b: RatedRow): number {
  const score = (r: RatedRow): number =>
    rating(r.Likelihood, r.Impact)?.score ?? 0;
  return score(b) - score(a) || (a.Id ?? 0) - (b.Id ?? 0);
}

export type MitigationState = MitigationStatus | "Overdue";

interface MitigationLike {
  Status: string | null;
  DueDate: Date | null;
}

const isStatus = (s: unknown): s is MitigationStatus =>
  (MITIGATION_STATUSES as readonly unknown[]).includes(s);

/** How a mitigation stands on `today`: Overdue once its due date has passed (by calendar
 *  date, so not on the day itself) and it is not Done; otherwise its status. */
export function mitigationState(
  m: MitigationLike,
  today: Date,
): MitigationState {
  if (dueState(m.DueDate, m.Status === "Done", today) === "late")
    return "Overdue";
  return isStatus(m.Status) ? m.Status : "Not started";
}

/** A risk's mitigations at a glance: how many, how many overdue, and the next date due among
 *  those not Done. */
export function mitigationSummary(
  ms: readonly MitigationLike[],
  today: Date,
): { total: number; overdue: number; nextDue: Date | null } {
  let overdue = 0;
  let nextDue: Date | null = null;
  for (const m of ms) {
    if (mitigationState(m, today) === "Overdue") overdue++;
    if (m.Status !== "Done" && m.DueDate && (!nextDue || m.DueDate < nextDue))
      nextDue = m.DueDate;
  }
  return { total: ms.length, overdue, nextDue };
}

/** The `n` highest-rated open risks, highest first. */
export function topRisks<T extends RatedRow & { IsOpen: boolean | null }>(
  risks: readonly T[],
  n = 3,
): T[] {
  return risks
    .filter((r) => r.IsOpen !== false)
    .sort(byRating)
    .slice(0, n);
}
