import * as React from "react";
import { useOverlays, useSpeelUI, useUrlState, urlString } from "@speel/react";
import type { MonthlyReport } from "../../entities/MonthlyReport";
import { openMonths } from "../status/months";
import { ReportHeader } from "./ReportHeader";
import { SubmissionProgress } from "./SubmissionProgress";
import { ReportSections } from "./ReportSections";
import {
  canFinalise,
  defaultMonth,
  finalisedSet,
  offeredMonths,
  reportState,
  showsSnapshot,
} from "./reportMonths";
import { PrintToolbar, PrintWindow } from "./print/PrintWindow";
import { printMonth, ReportDocument } from "./print/ReportDocument";
import { usePrintWindow } from "./print/usePrintWindow";
import { useMonthlyReports } from "./useMonthlyReports";
import { useReportView } from "./useReportView";
import { useReportActions } from "./useReportActions";

/** One month: its header, who has submitted, and its pack. */
const ReportMonth: React.FC<{
  rows: readonly MonthlyReport[];
  today: Date;
  /** Re-reads the reports after a finalise or reopen. */
  reloadReports: () => Promise<void>;
  /** The last re-read of the reports failed: what shows may be out of date. */
  reportsFailed: boolean;
  /** Where focus goes after a finalise or reopen. */
  focusHeading: () => void;
}> = ({ rows, today, reloadReports, reportsFailed, focusHeading }) => {
  const ui = useSpeelUI();
  const { toast } = useOverlays();
  const [{ month: asked }, setUrl] = useUrlState({ month: urlString() });
  const months = offeredMonths(today, rows);
  const month =
    asked !== null && months.includes(asked)
      ? asked
      : defaultMonth(today, rows);
  // A missing, malformed or unoffered month is corrected in place: no Back step to it.
  React.useEffect(() => {
    if (asked !== month) setUrl({ month });
  }, [asked, month, setUrl]);

  const report = rows.find((r) => r.Month === month) ?? null;
  const state = reportState(
    month,
    report,
    openMonths(today, finalisedSet(rows)),
  );
  const { view, failed, reload } = useReportView(month, report, state);
  const { actions, notes } = useReportActions({
    month,
    state,
    today,
    missing: view?.progress?.missing ?? null,
    onDone: async () => {
      await reloadReports();
      reload();
      focusHeading();
    },
  });

  // The print window shows the month it was opened on: another month closes it.
  const print = usePrintWindow(`Report ${month}`);
  const closePrint = print.close;
  React.useEffect(() => closePrint, [month, closePrint]);

  return (
    <>
      <ReportHeader
        months={months}
        month={month}
        onMonth={(m) => setUrl({ month: m })}
        state={state}
        report={report}
        today={today}
        actions={
          <>
            <span data-feature="report.print">
              <ui.Button
                text="Print"
                iconName="Print"
                // The month's main action once there is nothing to finalise.
                appearance={canFinalise(state) ? "secondary" : "primary"}
                disabled={!view}
                onClick={() => {
                  if (!print.open())
                    toast.error(
                      "The browser blocked the print window. Allow pop-ups for this site, then try again.",
                    );
                }}
              />
            </span>
            {actions}
          </>
        }
      >
        {notes}
      </ReportHeader>
      {((failed && view) || reportsFailed) && (
        // A re-read that failed keeps what was shown, and says it may be out of date.
        <ui.MessageBar
          intent="warning"
          actions={
            <ui.Button
              text="Retry"
              appearance="secondary"
              onClick={() => {
                void reloadReports();
                reload();
              }}
            />
          }
        >
          Could not refresh the report. What shows may be out of date.
        </ui.MessageBar>
      )}
      {failed && !view ? (
        <div className="pt-empty">
          <p className="pt-prose">Could not load the report.</p>
          <ui.Button
            text="Retry"
            iconName="Refresh"
            appearance="secondary"
            onClick={reload}
          />
        </div>
      ) : !view ? (
        <ui.Spinner label="Loading report…" />
      ) : (
        <>
          {view.progress && <SubmissionProgress progress={view.progress} />}
          <ReportSections snapshot={view.snapshot} month={month} />
        </>
      )}
      {print.target && view && (
        <PrintWindow target={print.target}>
          <PrintToolbar month={printMonth(month)} state={state} />
          <ReportDocument
            snapshot={view.snapshot}
            // A finalised month's stored pack (the view carries no progress then); a
            // preview still showing while it reloads keeps its watermark.
            final={showsSnapshot(state) && view.progress === null}
            finalisedBy={report?.FinalisedBy?.Title ?? null}
            finalisedAt={report?.FinalisedAt ?? null}
          />
        </PrintWindow>
      )}
    </>
  );
};

/** The monthly report: pick a month, see who has submitted, and read its pack. */
export const ReportsScreen: React.FC = () => {
  const ui = useSpeelUI();
  const reports = useMonthlyReports();
  const [today] = React.useState(() => new Date());
  const [retrying, setRetrying] = React.useState(false);
  const heading = React.useRef<HTMLHeadingElement>(null);

  let body: React.ReactNode;
  if (!reports.rows) body = <ui.Spinner label="Loading reports…" />;
  else if (reports.failed && reports.rows.length === 0)
    body = (
      <div className="pt-empty">
        <p className="pt-prose">Could not load reports.</p>
        <ui.Button
          text="Retry"
          iconName="Refresh"
          appearance="secondary"
          disabled={retrying}
          onClick={() => {
            setRetrying(true);
            void reports.reload().finally(() => setRetrying(false));
          }}
        />
      </div>
    );
  else
    body = (
      <ReportMonth
        rows={reports.rows}
        today={today}
        reloadReports={reports.reload}
        reportsFailed={reports.failed}
        focusHeading={() => heading.current?.focus()}
      />
    );

  return (
    <div className="pt-stack">
      <h2 ref={heading} tabIndex={-1} className="pt-title pt-focus-target">
        Reports
      </h2>
      {body}
    </div>
  );
};
