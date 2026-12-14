// Plain data, no speel imports: health as the team reported it, else the schedule.
import type { Project } from "../../entities/Project";
import { isRag, isSubmittedState, type Rag } from "../../entities/statusValues";
import { HEALTH_LABEL, projectHealth, type Health } from "../projects/health";
import { isMonthKey, monthShort } from "./months";
import { oneEachMonth, type StatusRow } from "./statusRules";

/** The latest submitted (or locked) status with a valid RAG and month — each month's own
 *  status only (see `statusFor`). A draft never counts. */
export function latestSubmitted<T extends StatusRow>(
  rows: readonly T[],
): T | null {
  let best: T | null = null;
  for (const r of oneEachMonth(rows))
    if (
      isSubmittedState(r.State) &&
      isRag(r.Rag) &&
      isMonthKey(r.Month) &&
      (!best || r.Month > (best.Month ?? ""))
    )
      best = r;
  return best;
}

/** A project's health: the latest reported RAG, or — with none — its schedule health. */
export type HealthView =
  | { kind: "reported"; rag: Rag; month: string }
  | { kind: "schedule"; health: Health };

export function healthView(
  p: Pick<Project, "Status" | "DueDate">,
  rows: readonly StatusRow[],
  today: Date,
): HealthView {
  const latest = latestSubmitted(rows);
  return latest
    ? {
        kind: "reported",
        rag: latest.Rag as Rag,
        month: latest.Month as string,
      }
    : { kind: "schedule", health: projectHealth(p, today) };
}

/** Health as one line of text (an export cell): "Yellow · Nov", "Late · schedule", "—". */
export function healthText(
  v: HealthView,
  today: Date,
  locale?: string,
): string {
  if (v.kind === "reported")
    return `${v.rag} · ${monthShort(v.month, today, locale)}`;
  return v.health === "none"
    ? HEALTH_LABEL.none
    : `${HEALTH_LABEL[v.health]} · schedule`;
}

const RAG_RANK: Record<Rag, number> = { Red: 0, Yellow: 1, Green: 2 };
const HEALTH_RANK: Record<Health, number> = {
  late: 0,
  "due-soon": 1,
  "on-track": 2,
  done: 3,
  none: 4,
};

/** Worst first: Red (or late), Yellow (or due soon), Green (or on track), done, none. */
export const healthRank = (v: HealthView): number =>
  v.kind === "reported" ? RAG_RANK[v.rag] : HEALTH_RANK[v.health];
