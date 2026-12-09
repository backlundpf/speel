import type { Tasks } from "../../../entities/Tasks";
import { TASK_STATUSES, type TaskStatus } from "../../../entities/taskStatuses";

/** What the board needs of a task to place it. */
export type BoardTask = Pick<Tasks, "Title" | "Status" | "DueDate">;

const isStatus = (s: unknown): s is TaskStatus =>
  (TASK_STATUSES as readonly unknown[]).includes(s);

/** Soonest due first, undated after; ties (and the undated) by title. */
const byDueThenTitle = (a: BoardTask, b: BoardTask): number => {
  const ad = a.DueDate?.getTime() ?? Infinity;
  const bd = b.DueDate?.getTime() ?? Infinity;
  if (ad !== bd) return ad - bd;
  return (a.Title ?? "").localeCompare(b.Title ?? "");
};

/**
 * The board's columns: one per status, in board order, empty ones included. A task whose
 * status is missing or unknown lands in the first column rather than disappearing.
 */
export function boardColumns<T extends BoardTask>(
  tasks: readonly T[],
): { status: TaskStatus; tasks: T[] }[] {
  return TASK_STATUSES.map((status, i) => ({
    status,
    tasks: tasks
      .filter((t) => (isStatus(t.Status) ? t.Status === status : i === 0))
      .sort(byDueThenTitle),
  }));
}

/** Whether a task matches the board's filter box: its title or its assignee's name
 *  contains the text, ignoring case and surrounding spaces. Empty matches all. */
export function matchesFilter(
  t: { Title: string | null; AssignedTo?: { Title?: string | null } | null },
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [t.Title, t.AssignedTo?.Title].some((s) =>
    (s ?? "").toLowerCase().includes(q),
  );
}
