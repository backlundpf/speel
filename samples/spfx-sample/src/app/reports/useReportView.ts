import * as React from "react";
import { useSpeelContext } from "@speel/react";
import type { MonthlyReport } from "../../entities/MonthlyReport";
import { buildReport } from "./buildReport";
import {
  loadPreviousReport,
  loadReportInput,
  loadStoredSnapshot,
} from "./loadReport";
import { submissionProgress } from "./progress";
import { showsSnapshot, type MonthReportState } from "./reportMonths";
import type { ReportSnapshot } from "./reportTypes";

export interface ReportView {
  snapshot: ReportSnapshot;
  /** Who has submitted; null for a finalised month (its pack is what was submitted). */
  progress: ReturnType<typeof submissionProgress> | null;
}

/**
 * A month's pack: a finalised month's from what was stored, any other month's built live
 * from fresh reads. The month's old view stays on screen during a reload; another month's
 * does not. A read that lands after a newer one started is dropped.
 */
export function useReportView(
  month: string,
  report: MonthlyReport | null,
  state: MonthReportState,
): { view: ReportView | null; failed: boolean; reload: () => void } {
  const db = useSpeelContext();
  const [loaded, setLoaded] = React.useState<{
    month: string;
    view: ReportView;
  } | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [nonce, setNonce] = React.useState(0);
  const reportRef = React.useRef(report);
  reportRef.current = report;
  const stored = showsSnapshot(state) && report !== null;
  const reportId = report?.Id;

  React.useEffect(() => {
    let live = true;
    setFailed(false);
    const load = async (): Promise<ReportView> => {
      if (stored && reportRef.current)
        return {
          snapshot: await loadStoredSnapshot(db, reportRef.current),
          progress: null,
        };
      const now = new Date();
      const [input, previous] = await Promise.all([
        loadReportInput(db, month, now),
        loadPreviousReport(db, month),
      ]);
      return {
        snapshot: buildReport(input, month, previous),
        progress: submissionProgress(input, month),
      };
    };
    load().then(
      (view) => {
        if (live) setLoaded({ month, view });
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [db, month, stored, reportId, nonce]);

  const reload = React.useCallback(() => setNonce((n) => n + 1), []);
  return {
    view: loaded && loaded.month === month ? loaded.view : null,
    failed,
    reload,
  };
}
