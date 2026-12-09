import type { DbContext } from "@speel/core";
import { Tasks, type TaskStatus } from "../../../entities/Tasks";

/**
 * Moves a task to another status: a tracked change, saved through a scope of its own so a
 * move that fails leaves nothing pending on the shared context. Throws if the task is gone.
 */
export async function moveTaskAsync(
  db: DbContext,
  taskId: number,
  status: TaskStatus,
): Promise<void> {
  const scope = db.createScope();
  const task = await scope.set(Tasks).findAsync(taskId);
  if (!task) throw new Error("This task no longer exists.");
  task.Status = status;
  await scope.saveChangesAsync();
}
