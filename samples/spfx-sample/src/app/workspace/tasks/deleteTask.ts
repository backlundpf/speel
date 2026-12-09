import type { DbContext } from "@speel/core";
import { Tasks } from "../../../entities/Tasks";
import { TaskComment } from "../../../entities/TaskComment";

/** Stages the removal of a task and its comments on `scope`. Does not save. */
export async function deleteTaskAsync(
  scope: DbContext,
  taskId: number,
): Promise<void> {
  const task = await scope.set(Tasks).findAsync(taskId);
  if (!task) return; // already gone
  const comments = await scope
    .set(TaskComment)
    .where((c) => c.TaskId.eq(taskId))
    .toArrayAsync();
  for (const c of comments) scope.set(TaskComment).remove(c);
  scope.set(Tasks).remove(task);
}
