import type { Project } from "../../entities/Project";

/** How a project stands against its due date. */
export type Health = "late" | "due-soon" | "on-track" | "done" | "none";

export const HEALTH_LABEL: Record<Health, string> = {
  late: "Late",
  "due-soon": "Due soon",
  "on-track": "On track",
  done: "Done",
  none: "—",
};

/** Days ahead of the due date that a project counts as due soon. */
const DUE_SOON_DAYS = 14;

const dayNumber = (d: Date): number =>
  Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);

/**
 * A project's health on `today`, by calendar date (the due date is date-only): complete is
 * done whatever the date; past due is late; due within two weeks is due soon.
 */
export function projectHealth(
  p: Pick<Project, "Status" | "DueDate">,
  today: Date,
): Health {
  if (p.Status === "Complete") return "done";
  if (!p.DueDate) return "none";
  const days = dayNumber(p.DueDate) - dayNumber(today);
  if (days < 0) return "late";
  return days <= DUE_SOON_DAYS ? "due-soon" : "on-track";
}
