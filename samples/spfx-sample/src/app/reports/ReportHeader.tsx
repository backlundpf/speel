import * as React from "react";
import { useSpeelUI } from "@speel/react";
import type { MonthlyReport } from "../../entities/MonthlyReport";
import { StatusPill } from "../shared/StatusPill";
import { shortDate } from "../shared/dates";
import { monthName } from "../status/months";
import type { MonthReportState } from "./reportMonths";

/** The month being reported on, how it stands, and what can be done with it. */
export const ReportHeader: React.FC<{
  months: readonly string[];
  month: string;
  onMonth: (month: string) => void;
  state: MonthReportState;
  report: MonthlyReport | null;
  today: Date;
  /** Print, Finalise and Reopen, at the end of the bar. */
  actions?: React.ReactNode;
  /** Under the bar: what the actions need to say (who may use them, a stuck finalise). */
  children?: React.ReactNode;
}> = ({ months, month, onMonth, state, report, today, actions, children }) => {
  const ui = useSpeelUI();
  const by = report?.FinalisedBy?.Title;
  const at = report?.FinalisedAt;
  return (
    <div className="pt-stack" data-feature="reports.month">
      <div className="pt-toolbar">
        <div className="pt-month-picker">
          <ui.Dropdown
            label="Month"
            value={month}
            options={months.map((key) => ({
              key,
              text: monthName(key, today),
              data: key,
            }))}
            onChange={(v) => onMonth(v as string)}
          />
        </div>
        <div className="pt-month-state">
          <StatusPill status={state} />
        </div>
        {actions && <div className="pt-toolbar-end">{actions}</div>}
      </div>
      {state === "Finalised" && (
        <p className="pt-meta">
          Finalised by {by ?? "someone"}
          {at ? ` on ${shortDate(at, today)}` : ""}
        </p>
      )}
      {children}
    </div>
  );
};
