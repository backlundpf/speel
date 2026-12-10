import type { DbContext } from "@speel/core";
import type { Project } from "../../entities/Project";
import { ProjectStatus } from "../../entities/ProjectStatus";
import {
  newStatusValues,
  type StatusRow,
  type TaskForSuggestion,
} from "./statusRules";

/**
 * Starts a project's status for `month`, through a scope of its own, so a start that fails
 * leaves nothing pending on the shared context. One status per project per month: if one
 * exists already (started elsewhere since the tab loaded), nothing is created. Throws when the
 * save fails.
 */
export async function startStatusAsync(
  db: DbContext,
  i: {
    project: Project;
    month: string;
    tasks: readonly TaskForSuggestion[];
    previous: StatusRow | null;
  },
): Promise<"started" | "exists"> {
  const projectId = i.project.Id ?? 0;
  const scope = db.createScope();
  const exists = await scope
    .set(ProjectStatus)
    .where((s) => s.ProjectId.eq(projectId))
    .where((s) => s.Month.eq(i.month))
    .anyAsync();
  if (exists) return "exists";
  scope.set(ProjectStatus).add(
    Object.assign(
      new ProjectStatus(),
      newStatusValues({
        projectTitle: i.project.Title,
        month: i.month,
        tasks: i.tasks,
        previous: i.previous,
      }),
      { ProjectId: projectId },
    ),
  );
  await scope.saveChangesAsync();
  return "started";
}
