// Plain data, no speel imports: the Overview's arithmetic, unit-tested on its own.
import { TASK_STATUSES, type TaskStatus } from "../../entities/taskStatuses";

export interface Progress {
  done: number;
  total: number;
  /** Every status in board order, empty ones included. */
  byStatus: { status: TaskStatus; count: number }[];
}

const isStatus = (s: unknown): s is TaskStatus =>
  (TASK_STATUSES as readonly unknown[]).includes(s);

/** How far a project's tasks have got. A missing or unknown status counts as To Do, the
 *  column the board shows it in. */
export function progressOf(
  tasks: readonly { Status: string | null }[],
): Progress {
  const byStatus = TASK_STATUSES.map((status) => ({ status, count: 0 }));
  for (const t of tasks)
    byStatus[isStatus(t.Status) ? TASK_STATUSES.indexOf(t.Status) : 0]!.count++;
  return {
    done: byStatus[TASK_STATUSES.indexOf("Done")]!.count,
    total: tasks.length,
    byStatus,
  };
}

/** The milestones still ahead (anything not Complete, overdue ones first), soonest by
 *  forecast — else plan — first, undated last; at most `n`. */
export function nextMilestones<
  T extends {
    Status: string | null;
    PlannedDate: Date | null;
    ForecastDate: Date | null;
  },
>(milestones: readonly T[], n = 3): T[] {
  const when = (m: T): number =>
    (m.ForecastDate ?? m.PlannedDate)?.getTime() ?? Infinity;
  return milestones
    .filter((m) => m.Status !== "Complete")
    .sort((a, b) => when(a) - when(b))
    .slice(0, n);
}
