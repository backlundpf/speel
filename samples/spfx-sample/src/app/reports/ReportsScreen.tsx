import * as React from "react";
import { useSpeelUI, useUrlState, urlString } from "@speel/react";
import type { MonthlyReport } from "../../entities/MonthlyReport";
import { openMonths } from "../status/months";
import { ReportHeader } from "./ReportHeader";
import { SubmissionProgress } from "./SubmissionProgress";
import { ReportSections } from "./ReportSections";
import {
  defaultMonth,
  finalisedSet,
  offeredMonths,
  reportState,
} from "./reportMonths";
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

  return (
    <>
      <ReportHeader
        months={months}
        month={month}
        onMonth={(m) => setUrl({ month: m })}
        state={state}
        report={report}
        today={today}
        actions={actions}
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
