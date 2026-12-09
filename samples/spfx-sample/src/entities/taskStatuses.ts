// Plain data, no speel imports: app logic and its unit tests read the statuses without
// loading the entity model.

/** A task's statuses, in board order. */
export const TASK_STATUSES = [
  "To Do",
  "In Progress",
  "Blocked",
  "Done",
] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
