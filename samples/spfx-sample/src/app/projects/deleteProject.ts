import type { DbContext } from "@speel/core";
import { Project } from "../../entities/Project";
import { Tasks } from "../../entities/Tasks";
import { TaskComment } from "../../entities/TaskComment";
import { Milestone } from "../../entities/Milestone";
import { ProjectArtifact } from "../../entities/ProjectArtifact";
import { Risk } from "../../entities/Risk";
import { Mitigation } from "../../entities/Mitigation";
import { ProjectStatus } from "../../entities/ProjectStatus";

/** Ids per `in` filter: each id is one `TaskId eq n` clause in the request's URL. */
export const IDS_PER_QUERY = 50;

/**
 * Removes a project and everything that belongs to it — its tasks and their comments, its
 * milestones, its risks and their mitigations, its monthly statuses, and its files. SharePoint lookups do not cascade: without this the children
 * would stay behind, pointing at nothing.
 *
 * A SharePoint batch is not a transaction: one locked file fails on its own while the rest
 * go. So this is three saves, bottom up. The first deletes comments and mitigations, the
 * second the tasks, milestones, risks, statuses and files; only when every one of them has gone does
 * it stage the project, which the caller's save then deletes. A failure keeps everything
 * above it, and deleting the project again finishes the job.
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
  const comments: TaskComment[] = [];
  for (let i = 0; i < taskIds.length; i += IDS_PER_QUERY) {
    const ids = taskIds.slice(i, i + IDS_PER_QUERY);
    comments.push(
      ...(await scope
        .set(TaskComment)
        .where((c) => c.TaskId.in(ids))
        .toArrayAsync()),
    );
  }
  const milestones = await scope
    .set(Milestone)
    .where((m) => m.ProjectId.eq(projectId))
    .toArrayAsync();
  const risks = await scope
    .set(Risk)
    .where((r) => r.ProjectId.eq(projectId))
    .toArrayAsync();
  const riskIds = risks.map((r) => r.Id).filter((id): id is number => !!id);
  const mitigations: Mitigation[] = [];
  for (let i = 0; i < riskIds.length; i += IDS_PER_QUERY) {
    const ids = riskIds.slice(i, i + IDS_PER_QUERY);
    mitigations.push(
      ...(await scope
        .set(Mitigation)
        .where((m) => m.RiskId.in(ids))
        .toArrayAsync()),
    );
  }
  const statuses = await scope
    .set(ProjectStatus)
    .where((s) => s.ProjectId.eq(projectId))
    .toArrayAsync();
  const files = await scope
    .set(ProjectArtifact)
    .where((a) => a.ProjectId.eq(projectId))
    .toArrayAsync();

  // Each level only once the level below it has gone: a comment or mitigation that cannot be
  // deleted keeps its task or risk, so nothing is left pointing at a deleted row where a
  // second delete could no longer find it.
  for (const c of comments) scope.set(TaskComment).remove(c);
  for (const m of mitigations) scope.set(Mitigation).remove(m);
  if (scope.changeTracker.hasChanges()) await scope.saveChangesAsync(); // throws on any failure
  for (const t of tasks) scope.set(Tasks).remove(t);
  for (const m of milestones) scope.set(Milestone).remove(m);
  for (const r of risks) scope.set(Risk).remove(r);
  for (const s of statuses) scope.set(ProjectStatus).remove(s);
  for (const f of files) scope.set(ProjectArtifact).remove(f);
  if (scope.changeTracker.hasChanges()) await scope.saveChangesAsync();
  scope.set(Project).remove(project);
}
