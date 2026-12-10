// Pure: which months the Reports screen offers, and how each stands.
import { REPORT_STATES, type ReportState } from "../../entities/reportValues";
import { addMonths, isMonthKey, monthKey, openMonths } from "../status/months";

/** How a month stands: its report's state, or — with none — Open or Not finalised. */
export type MonthReportState = ReportState | "Open" | "Not finalised";

type ReportRow = { Month: string | null; State: string | null };

const isState = (s: unknown): s is ReportState =>
  (REPORT_STATES as readonly unknown[]).includes(s);

/** The months whose report is final. */
export const finalisedSet = (reports: readonly ReportRow[]): Set<string> =>
  new Set(
    reports
      .filter((r) => r.State === "Finalised" && isMonthKey(r.Month))
      .map((r) => r.Month!),
  );

/** Every month with a report, the open months, this month and the six before it: newest
 *  first, once each. */
export function offeredMonths(
  today: Date,
  reports: readonly ReportRow[],
): string[] {
  const current = monthKey(today);
  const all = new Set<string>([
    current,
    ...openMonths(today, finalisedSet(reports)),
    ...Array.from({ length: 6 }, (_, i) => addMonths(current, -(i + 1))),
    ...reports.map((r) => r.Month).filter(isMonthKey),
  ]);
  return [...all].sort().reverse();
}

/** The newest open month, else this month. */
export const defaultMonth = (
  today: Date,
  reports: readonly ReportRow[],
): string => openMonths(today, finalisedSet(reports))[0] ?? monthKey(today);

export function reportState(
  month: string,
  report: { State: string | null } | null,
  open: readonly string[],
): MonthReportState {
  if (report && isState(report.State)) return report.State;
  return open.includes(month) ? "Open" : "Not finalised";
}

/** Finalise is offered on an open month, and on one reopened or stuck half-way. */
export const canFinalise = (s: MonthReportState): boolean =>
  s === "Open" || s === "Reopened" || s === "Finalising";

/** Reopen is offered on a final month, and on one stuck half-way (to back it out). */
export const canReopen = (s: MonthReportState): boolean =>
  s === "Finalised" || s === "Finalising";

/** Only a final month renders from what was stored; every other month is a live preview. */
export const showsSnapshot = (s: MonthReportState): boolean =>
  s === "Finalised";
