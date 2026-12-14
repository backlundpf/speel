import * as React from "react";
import { useOverlays, useSpeelContext } from "@speel/react";
import { ProjectStatus } from "../../entities/ProjectStatus";
import { errMsg } from "../shared/errors";

const EMPTY: ReadonlyMap<number, ProjectStatus[]> = new Map();

export interface PortfolioStatuses {
  /** Each project's statuses by project id; null until loaded. */
  byProject: ReadonlyMap<number, ProjectStatus[]> | null;
  /** The load failed: `byProject` is empty, not "none submitted". */
  failed: boolean;
}

/**
 * Every project's statuses, by project id, read once (no tracking: the portfolio only reads
 * them) for its Health and month-status columns. A failed load toasts and reads as none for
 * health, which falls back to the schedule; `failed` says it is not known.
 */
export function usePortfolioStatuses(): PortfolioStatuses {
  const db = useSpeelContext();
  const { toast } = useOverlays();
  const [map, setMap] = React.useState<ReadonlyMap<
    number,
    ProjectStatus[]
  > | null>(null);
  const [failed, setFailed] = React.useState(false);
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
        setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [db]);
  return { byProject: map, failed };
}
