import * as React from "react";
import { useSpeelContext } from "@speel/react";
import { MonthlyReport } from "../../entities/MonthlyReport";

export interface MonthlyReports {
  /** One report per month (the first made, if two were); null until the first load lands. */
  rows: MonthlyReport[] | null;
  /** The last load failed: `rows` is what was shown before (perhaps nothing). */
  failed: boolean;
  /** Re-reads; the old rows stay until the new ones land. */
  reload: () => Promise<void>;
}

/** Each month's report, with who finalised it, read fresh (no tracking). Two finalises of a
 *  new month at once can make two rows: the lowest id is the month's, everywhere. */
export function oneEachMonth(rows: readonly MonthlyReport[]): MonthlyReport[] {
  const byMonth = new Map<string, MonthlyReport>();
  for (const r of rows) {
    if (!r.Month) continue;
    const seen = byMonth.get(r.Month);
    if (!seen || (r.Id ?? Infinity) < (seen.Id ?? Infinity))
      byMonth.set(r.Month, r);
  }
  return [...byMonth.values()];
}

export function useMonthlyReports(): MonthlyReports {
  const db = useSpeelContext();
  const [rows, setRows] = React.useState<MonthlyReport[] | null>(null);
  const [failed, setFailed] = React.useState(false);
  const alive = React.useRef(true);
  const latest = React.useRef(0);
  const reload = React.useCallback(async (): Promise<void> => {
    const run = ++latest.current;
    try {
      const read = await db
        .set(MonthlyReport)
        .asNoTracking()
        .include((r) => r.FinalisedBy)
        .toArrayAsync();
      if (!alive.current || run !== latest.current) return;
      setRows(oneEachMonth(read));
      setFailed(false);
    } catch {
      if (!alive.current || run !== latest.current) return;
      setRows((r) => r ?? []);
      setFailed(true);
    }
  }, [db]);
  React.useEffect(() => {
    alive.current = true;
    void reload();
    return () => {
      alive.current = false;
    };
  }, [reload]);
  return { rows, failed, reload };
}
