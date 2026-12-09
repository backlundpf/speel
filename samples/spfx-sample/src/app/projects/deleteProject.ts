import type { DbContext } from "@speel/core";
import { Project } from "../../entities/Project";
import { Tasks } from "../../entities/Tasks";
import { TaskComment } from "../../entities/TaskComment";
import { Milestone } from "../../entities/Milestone";
import { ProjectArtifact } from "../../entities/ProjectArtifact";

/**
 * Stages the removal of a project and everything that belongs to it — its tasks and their
 * comments, its milestones and its files — on `scope`, so one save takes them all or none.
 * SharePoint lookups do not cascade: without this the children would stay behind, pointing
 * at nothing. Does not save.
 */
export async function deleteProjectAsync(
  scope: DbContext,
  projectId: number,
): Promise<void> {
  const project = await scope.set(Project).findAsync(projectId);
  if (!project) return; // already gone
  const tasks = await scope
    .set(Tasks)
    .where((t) => t.ProjectId.eq(projectId))
    .toArrayAsync();
  const taskIds = tasks.map((t) => t.Id).filter((id): id is number => !!id);
  const comments = taskIds.length
    ? await scope
        .set(TaskComment)
        .where((c) => c.TaskId.in(taskIds))
        .toArrayAsync()
    : [];
  const milestones = await scope
    .set(Milestone)
    .where((m) => m.ProjectId.eq(projectId))
    .toArrayAsync();
  const files = await scope
    .set(ProjectArtifact)
    .where((a) => a.ProjectId.eq(projectId))
    .toArrayAsync();

  for (const c of comments) scope.set(TaskComment).remove(c);
  for (const t of tasks) scope.set(Tasks).remove(t);
  for (const m of milestones) scope.set(Milestone).remove(m);
  for (const f of files) scope.set(ProjectArtifact).remove(f);
  scope.set(Project).remove(project);
}
