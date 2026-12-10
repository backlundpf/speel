import * as React from "react";
import { useOverlays, useSpeelContext } from "@speel/react";
import { ProjectStatus } from "../../entities/ProjectStatus";
import { errMsg } from "../shared/errors";

const EMPTY: ReadonlyMap<number, ProjectStatus[]> = new Map();

/**
 * Every project's statuses, by project id, read once (no tracking: the portfolio only reads
 * them) for its Health and month-status columns. Null until loaded; a failed load toasts and
 * reads as none, so health falls back to the schedule.
 */
export function usePortfolioStatuses(): ReadonlyMap<
  number,
  ProjectStatus[]
> | null {
  const db = useSpeelContext();
  const { toast } = useOverlays();
  const [map, setMap] = React.useState<ReadonlyMap<
    number,
    ProjectStatus[]
  > | null>(null);
  React.useEffect(() => {
    let live = true;
    db.set(ProjectStatus)
      .asNoTracking()
      .toArrayAsync()
      .then((rows) => {
        if (!live) return;
        const next = new Map<number, ProjectStatus[]>();
        for (const r of rows) {
          if (r.ProjectId === null || r.ProjectId === undefined) continue;
          const list = next.get(r.ProjectId) ?? [];
          list.push(r);
          next.set(r.ProjectId, list);
        }
        setMap(next);
      })
      .catch((e) => {
        if (!live) return;
        toast.error(errMsg(e), { title: "Could not load statuses" });
        setMap(EMPTY);
      });
    return () => {
      live = false;
    };
  }, [db]);
  return map;
}
