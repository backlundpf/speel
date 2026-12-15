import * as React from "react";
import { useOverlays, useSpeelContext } from "@speel/react";
import type { Project } from "../../entities/Project";
import { Tasks } from "../../entities/Tasks";
import { Milestone } from "../../entities/Milestone";
import { errMsg } from "../../app/shared/errors";
import { OverviewCards } from "../../app/shared/overview/OverviewCards";
import { latestSubmitted } from "../../app/status/reportedHealth";
import type { PortalStatuses } from "../PortalWorkspace";
import { TEAM_ONLY_FIELDS } from "../teamOnlyFields";

/** A project at a glance, for its customer: no risks. */
export const PortalOverview: React.FC<{
  project: Project;
  statuses: PortalStatuses;
  onOpen: (tab: "status" | "tasks") => void;
}> = ({ project, statuses, onOpen }) => {
  const db = useSpeelContext();
  const { toast } = useOverlays();
  const [tasks, setTasks] = React.useState<Tasks[] | null>(null);
  const [milestones, setMilestones] = React.useState<Milestone[] | null>(null);
  const projectId = project.Id ?? 0;

  React.useEffect(() => {
    let live = true;
    Promise.all([
      db
        .set(Tasks)
        .where((t) => t.ProjectId.eq(projectId))
        .toArrayAsync(),
      db
        .set(Milestone)
        .where((m) => m.ProjectId.eq(projectId))
        .toArrayAsync(),
    ])
      .then(([t, m]) => {
        if (!live) return;
        setTasks(t);
        setMilestones(m);
      })
      .catch((e) => {
        if (!live) return;
        toast.error(errMsg(e), { title: "Could not load the summary" });
        // Shown as none rather than loading for ever.
        setTasks([]);
        setMilestones([]);
      });
    return () => {
      live = false;
    };
  }, [db, projectId]);

  return (
    <OverviewCards
      project={project}
      version={0}
      tasks={tasks}
      milestones={milestones}
      latest={
        statuses === null
          ? undefined
          : statuses === "failed"
            ? "failed"
            : latestSubmitted(statuses)
      }
      onOpenStatus={() => onOpen("status")}
      omitFields={TEAM_ONLY_FIELDS}
      onOpenTasks={() => onOpen("tasks")}
    />
  );
};
