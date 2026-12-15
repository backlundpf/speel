import * as React from "react";
import { useOverlays, useSpeelContext } from "@speel/react";
import { ProjectStatus } from "../entities/ProjectStatus";
import type { Project } from "../entities/Project";
import { ProjectsTable } from "../app/shared/ProjectsTable";
import { errMsg } from "../app/shared/errors";
import { usePortalRoute } from "./usePortalRoute";
import { reportedOnly } from "./queries";
import { TEAM_ONLY_FIELDS } from "./teamOnlyFields";

/** Each project's reported statuses by project id, for Health; null until loaded. */
function useReportedStatuses(): ReadonlyMap<number, ProjectStatus[]> | null {
  const db = useSpeelContext();
  const { toast } = useOverlays();
  const [map, setMap] = React.useState<ReadonlyMap<
    number,
    ProjectStatus[]
  > | null>(null);
  React.useEffect(() => {
    let live = true;
    reportedOnly(db.set(ProjectStatus).asNoTracking())
      .toArrayAsync()
      .then((rows) => {
        if (!live) return;
        const next = new Map<number, ProjectStatus[]>();
        for (const r of rows) {
          if (r.ProjectId === null || r.ProjectId === undefined) continue;
          next.set(r.ProjectId, [...(next.get(r.ProjectId) ?? []), r]);
        }
        setMap(next);
      })
      .catch((e) => {
        if (!live) return;
        // Health falls back to the schedule.
        toast.error(errMsg(e), { title: "Could not load statuses" });
        setMap(new Map());
      });
    return () => {
      live = false;
    };
  }, [db]);
  return map;
}

/** The customer's projects — only projects with a customer — each opening its workspace. */
export const PortalProjects: React.FC = () => {
  const [, navigate] = usePortalRoute();
  const statuses = useReportedStatuses();
  return (
    <ProjectsTable
      viewsId="portal-projects"
      statusesByProject={statuses}
      query={(s) => s.where((p) => p.CustomerId.isNotNull())}
      onOpen={(p: Project) => navigate({ project: p.Id ?? 0, tab: undefined })}
      emptyMessage="No projects to show — try another view."
      omitFields={TEAM_ONLY_FIELDS}
    />
  );
};
