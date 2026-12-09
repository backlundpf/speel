import type { Project } from "../../entities/Project";

/** How a project, task or milestone stands against its due date. */
export type Health = "late" | "due-soon" | "on-track" | "done" | "none";

export const HEALTH_LABEL: Record<Health, string> = {
  late: "Late",
  "due-soon": "Due soon",
  "on-track": "On track",
  done: "Done",
  none: "—",
};

/** Days ahead of the due date that something counts as due soon. */
const DUE_SOON_DAYS = 14;

const dayNumber = (d: Date): number =>
  Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);

/**
 * How something with a date-only due date stands on `today`, by calendar date: done is done
 * whatever the date; past due is late; due within two weeks (today included) is due soon.
 */
export function dueState(due: Date | null, done: boolean, today: Date): Health {
  if (done) return "done";
  if (!due) return "none";
  const days = dayNumber(due) - dayNumber(today);
  if (days < 0) return "late";
  return days <= DUE_SOON_DAYS ? "due-soon" : "on-track";
}

/** A project's health on `today`: a complete project is done, otherwise its due date decides. */
export function projectHealth(
  p: Pick<Project, "Status" | "DueDate">,
  today: Date,
): Health {
  return dueState(p.DueDate, p.Status === "Complete", today);
}
