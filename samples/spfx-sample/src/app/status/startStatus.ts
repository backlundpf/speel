import type { DbContext } from "@speel/core";
import type { SpeelIdentity } from "@speel/identity";
import { folderFor } from "../access/accessModel";
import { syncStatusPermissionsAsync } from "../access/customerAccess";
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
 *
 * A customer project's status starts in the customer's folder and — a draft — is then made
 * the team's alone; `access` is "failed" when that last step did not take (the status saved),
 * identity being unavailable among the reasons.
 */
export async function startStatusAsync(
  db: DbContext,
  i: {
    project: Project;
    month: string;
    tasks: readonly TaskForSuggestion[];
    previous: StatusRow | null;
    identity?: SpeelIdentity;
  },
): Promise<{ outcome: "started" | "exists"; access: "ok" | "failed" }> {
  const projectId = i.project.Id ?? 0;
  const scope = db.createScope();
  const exists = await scope
    .set(ProjectStatus)
    .where((s) => s.ProjectId.eq(projectId))
    .where((s) => s.Month.eq(i.month))
    .anyAsync();
  if (exists) return { outcome: "exists", access: "ok" };
  const folder = folderFor(i.project);
  const status = Object.assign(
    new ProjectStatus(),
    newStatusValues({
      projectTitle: i.project.Title,
      month: i.month,
      tasks: i.tasks,
      previous: i.previous,
    }),
    { ProjectId: projectId },
  );
  scope.set(ProjectStatus).add(status, folder === undefined ? {} : { folder });
  await scope.saveChangesAsync();
  const access =
    folder !== undefined
      ? await syncStatusPermissionsAsync(i.identity, status, i.project)
      : "ok";
  return { outcome: "started", access };
}
