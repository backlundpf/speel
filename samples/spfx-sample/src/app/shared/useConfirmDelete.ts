import * as React from "react";
import type { DbContext } from "@speel/core";
import { useOverlays, useSpeelContext } from "@speel/react";
import { errMsg } from "./errors";

export interface DeleteRequest {
  /** The question, e.g. "Delete task?" — also the confirm dialog's name. */
  title: string;
  /** What goes, and where it goes. */
  message: string;
  /** The busy label while it runs, e.g. "Deleting task…". */
  label: string;
  /** Stages the removals on the scope it is handed. Do not save: the hook does. */
  run: (scope: DbContext) => Promise<void>;
  /** The toast once it is done, e.g. "Task deleted". */
  done: string;
  /**
   * After a delete was attempted, whether or not it worked: a delete that saves in steps can
   * fail after some rows went, so the screen re-reads rather than trusting what it shows.
   */
  attempted?: () => void;
}

/**
 * Asks, then deletes through a scope of its own: a delete that fails leaves nothing pending
 * on the shared context for the next unrelated save to carry out. Resolves whether it
 * deleted.
 */
export function useConfirmDelete(): (req: DeleteRequest) => Promise<boolean> {
  const db = useSpeelContext();
  const { confirm, tasks, toast } = useOverlays();
  return React.useCallback(
    async (req) => {
      const ok = await confirm({
        title: req.title,
        message: req.message,
        confirmText: "Delete",
        destructive: true,
      });
      if (!ok) return false;
      try {
        await tasks.run(
          async () => {
            const scope = db.createScope();
            await req.run(scope);
            await scope.saveChangesAsync();
          },
          { label: req.label, blocking: true },
        );
        toast.success(req.done);
        return true;
      } catch (e) {
        toast.error(errMsg(e), { title: "Delete failed" });
        return false;
      } finally {
        req.attempted?.();
      }
    },
    [db, confirm, tasks, toast],
  );
}
