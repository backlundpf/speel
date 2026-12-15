import * as React from "react";
import type { Project } from "../../entities/Project";
import { MilestonesTable } from "../../app/shared/MilestonesTable";

/** A project's milestones, read-only. */
export const PortalMilestones: React.FC<{ project: Project }> = ({
  project,
}) => (
  <MilestonesTable
    projectId={project.Id ?? 0}
    emptyMessage="No milestones yet."
  />
);
