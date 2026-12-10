import * as React from "react";
import { useSpeelContext } from "@speel/react";
import { MonthlyReport } from "../../entities/MonthlyReport";
import { isMonthKey, openMonths } from "./months";

const NONE: ReadonlySet<string> = new Set();

/**
 * The months whose monthly report is final, so they take no more statuses: the one place the
 * app learns them. Read on every mount (no tracking); null until that read lands. A failed
 * read gives none, so a month stays open rather than vanishing.
 */
export function useFinalisedMonths(): ReadonlySet<string> | null {
  const db = useSpeelContext();
  const [months, setMonths] = React.useState<ReadonlySet<string> | null>(null);
  React.useEffect(() => {
    let live = true;
    db.set(MonthlyReport)
      .asNoTracking()
      .where((r) => r.State.eq("Finalised"))
      .toArrayAsync()
      .then((rows) => {
        if (live)
          setMonths(new Set(rows.map((r) => r.Month).filter(isMonthKey)));
      })
      .catch(() => {
        if (live) setMonths(NONE);
      });
    return () => {
      live = false;
    };
  }, [db]);
  return months;
}

/** The months open for statuses on `today`, newest first; null while that isn't known yet. */
export function useOpenMonths(today: Date): readonly string[] | null {
  const finalised = useFinalisedMonths();
  return finalised ? openMonths(today, finalised) : null;
}
