// Plain data, no speel imports: what a monthly status starts from and how a month stands,
// over plain rows, so the monthly report reads statuses the same way.
import { STATUS_STATES, type StatusState } from "../../entities/statusValues";
import { addMonths, isMonthKey, monthKey } from "./months";

/** A status as these rules read it: structural, so a loaded entity or a plain row fits. */
export interface StatusRow {
  Id?: number;
  ProjectId: number | null;
  Month: string | null;
  Rag: string | null;
  State: string | null;
  PercentComplete?: number | null;
  KeyUpdate?: string | null;
  Issues?: string | null;
  NextSteps?: string | null;
}

export interface TaskForSuggestion {
  Status: string | null;
  EstimateHours: number | null;
}

const hasEstimate = (t: TaskForSuggestion): boolean =>
  typeof t.EstimateHours === "number" && t.EstimateHours > 0;

/**
 * The % complete the tracker suggests: done estimate-hours over all estimated hours when any
 * task has an estimate, otherwise done tasks over all tasks. A whole percent; null with no
 * tasks (nothing to suggest).
 */
export function suggestPercent(
  tasks: readonly TaskForSuggestion[],
): number | null {
  if (tasks.length === 0) return null;
  const estimated = tasks.filter(hasEstimate);
  if (estimated.length > 0) {
    const total = estimated.reduce((s, t) => s + (t.EstimateHours ?? 0), 0);
    const done = estimated
      .filter((t) => t.Status === "Done")
      .reduce((s, t) => s + (t.EstimateHours ?? 0), 0);
    return Math.round((done / total) * 100);
  }
  const done = tasks.filter((t) => t.Status === "Done").length;
  return Math.round((done / tasks.length) * 100);
}

/** The status with the greatest valid month before `month`, in any state. */
export function latestBefore<T extends StatusRow>(
  rows: readonly T[],
  month: string,
): T | null {
  let best: T | null = null;
  for (const r of rows)
    if (
      isMonthKey(r.Month) &&
      r.Month < month &&
      (!best || r.Month > (best.Month ?? ""))
    )
      best = r;
  return best;
}

/** The rolling text a new month starts from: last status's issues and next steps. */
export function carryForward(
  previous: Pick<StatusRow, "Issues" | "NextSteps"> | null,
): { Issues: string | null; NextSteps: string | null } {
  return {
    Issues: previous?.Issues ?? null,
    NextSteps: previous?.NextSteps ?? null,
  };
}

/** Milestones reached in `month`: an actual date inside it. */
export const milestonesHit = (
  ms: readonly { ActualDate: Date | null }[],
  month: string,
): number =>
  ms.filter((m) => m.ActualDate && monthKey(m.ActualDate) === month).length;

/** A status's title, so the list reads well in SharePoint: "<Project> — <YYYY-MM>". */
export const statusTitle = (
  projectTitle: string | null,
  month: string,
): string => `${projectTitle?.trim() || "(Untitled project)"} — ${month}`;

/** What Start writes: the title, the month, Draft, the suggestion and the carried text. RAG,
 *  key update and progress start blank. */
export function newStatusValues(i: {
  projectTitle: string | null;
  month: string;
  tasks: readonly TaskForSuggestion[];
  previous: StatusRow | null;
}): {
  Title: string;
  Month: string;
  State: "Draft";
  Rag: null;
  KeyUpdate: null;
  Progress: null;
  PercentComplete: number | null;
  Issues: string | null;
  NextSteps: string | null;
} {
  return {
    Title: statusTitle(i.projectTitle, i.month),
    Month: i.month,
    State: "Draft",
    Rag: null,
    KeyUpdate: null,
    Progress: null,
    PercentComplete: suggestPercent(i.tasks),
    ...carryForward(i.previous),
  };
}

/**
 * The status of `month`. One per project per month is checked before creating, but two people
 * starting the same month at once can still make two: then the first made (lowest id) is the
 * month's, everywhere — the card, the health and the portfolio.
 */
export function statusFor<T extends StatusRow>(
  rows: readonly T[],
  month: string,
): T | null {
  let best: T | null = null;
  for (const r of rows)
    if (
      r.Month === month &&
      (!best || (r.Id ?? Infinity) < (best.Id ?? Infinity))
    )
      best = r;
  return best;
}

/** Each month's own status (see `statusFor`), the others for the same month left out. */
export function oneEachMonth<T extends StatusRow>(rows: readonly T[]): T[] {
  return rows.filter((r) => r.Month !== null && statusFor(rows, r.Month) === r);
}

/**
 * The months before the open ones, one status each, newest first: before the oldest open month,
 * or — with none open — up to this month. A month in the future (written outside the app) is
 * not past.
 */
export function pastMonths<T extends StatusRow>(
  rows: readonly T[],
  open: readonly string[],
  today: Date,
): T[] {
  const before = open.length
    ? [...open].sort()[0]!
    : addMonths(monthKey(today), 1);
  return oneEachMonth(rows)
    .filter((r) => isMonthKey(r.Month) && r.Month < before)
    .sort((a, b) => (b.Month ?? "").localeCompare(a.Month ?? ""));
}

/** How `month` stands: None with no status, else its state (an unknown one reads Draft). */
export function monthState(
  rows: readonly StatusRow[],
  month: string,
): "None" | StatusState {
  const r = statusFor(rows, month);
  if (!r) return "None";
  return (STATUS_STATES as readonly unknown[]).includes(r.State)
    ? (r.State as StatusState)
    : "Draft";
}
