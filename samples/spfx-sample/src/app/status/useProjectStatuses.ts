import * as React from "react";
import { useOverlays, useSpeelContext } from "@speel/react";
import { ProjectStatus } from "../../entities/ProjectStatus";
import { errMsg } from "../shared/errors";

export interface ProjectStatuses {
  /** Newest month first; null until the first load lands. */
  rows: ProjectStatus[] | null;
  /** Re-reads; the old rows stay on screen until the new ones land. */
  reload: () => Promise<void>;
  /** The last load failed: what is shown (perhaps nothing) is not the list. */
  failed: boolean;
}

/**
 * A project's monthly statuses, loaded once for the workspace: the header's health, the
 * Overview's latest status and the Status tab all read these rows. Tracked, so the Status tab's
 * form edits them in place; each with its Project (an `include`), which the form requires.
 */
export function useProjectStatuses(projectId: number): ProjectStatuses {
  const db = useSpeelContext();
  const { toast } = useOverlays();
  const [rows, setRows] = React.useState<ProjectStatus[] | null>(null);
  const [failed, setFailed] = React.useState(false);
  const alive = React.useRef(true);
  const latest = React.useRef(0);
  React.useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );

  const reload = React.useCallback(async (): Promise<void> => {
    const run = ++latest.current;
    try {
      const next = await db
        .set(ProjectStatus)
        .where((s) => s.ProjectId.eq(projectId))
        .include((s) => s.Project)
        .orderBy((s) => s.Month, "desc")
        .toArrayAsync();
      // A slower, older load never overwrites a newer one.
      if (alive.current && run === latest.current) {
        setRows(next);
        setFailed(false);
      }
    } catch (e) {
      if (alive.current && run === latest.current) {
        toast.error(errMsg(e), { title: "Could not load statuses" });
        // Keep what was shown; with nothing yet, health falls back to the schedule.
        setRows((r) => r ?? []);
        setFailed(true);
      }
    }
  }, [db, projectId]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  return { rows, reload, failed };
}
