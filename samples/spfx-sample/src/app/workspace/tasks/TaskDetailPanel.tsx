import * as React from "react";
import { SpeelForm, SpeelPanel, useOverlays, useSpeelUI } from "@speel/react";
import type { Tasks } from "../../../entities/Tasks";
import { StatusPill } from "../../shared/StatusPill";
import { useConfirmDelete } from "../../shared/useConfirmDelete";
import { useInlineEdit } from "../../shared/useInlineEdit";
import { TASK_SECTIONS } from "./taskForm";
import { TaskComments } from "./TaskComments";
import { deleteTaskAsync } from "./deleteTask";
import { TaskView } from "../../shared/tasks/TaskView";

/**
 * One task, beside the work: a header with its status and actions, its form (read
 * first; the app switches it to edit and back), and its comments.
 */
export const TaskDetailPanel: React.FC<{
  task: Tasks | null;
  onClose: () => void;
  onChanged: () => void;
}> = ({ task, onClose, onChanged }) => {
  const ui = useSpeelUI();
  const { toast } = useOverlays();
  const confirmDelete = useConfirmDelete();
  const { mode, edit, backToView, formArea, editButton } = useInlineEdit(task);
  const [moreOpen, setMoreOpen] = React.useState(false);
  // Bumped after a save: the entity changed in place, so the header and view re-read it.
  const [version, setVersion] = React.useState(0);

  const remove = async (t: Tasks): Promise<void> => {
    const deleted = await confirmDelete({
      title: "Delete task?",
      message: `"${t.Title ?? "This task"}" and its comments go to the site recycle bin.`,
      label: "Deleting task…",
      run: (scope) => deleteTaskAsync(scope, t.Id ?? 0),
      done: "Task deleted",
    });
    if (deleted) {
      onClose();
      onChanged();
    }
  };

  return (
    <SpeelPanel
      open={task !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={task ? task.Title?.trim() || "(Untitled task)" : "Task"}
      size="large"
    >
      {task && (
        <div data-feature="task.detail" className="pt-panel-body">
          <div className="pt-panel-head">
            <StatusPill status={task.Status} />
            <div className="pt-toolbar-end">
              {mode === "view" && (
                <span ref={editButton}>
                  <ui.Button
                    text="Edit"
                    iconName="Edit"
                    appearance="secondary"
                    onClick={edit}
                  />
                </span>
              )}
              <ui.Menu
                open={moreOpen}
                onOpenChange={setMoreOpen}
                sections={[
                  {
                    key: "task",
                    items: [
                      {
                        key: "delete",
                        text: "Delete task",
                        iconName: "Delete",
                        onClick: () => void remove(task),
                      },
                    ],
                  },
                ]}
                trigger={
                  <ui.IconButton
                    iconName="More"
                    title="More"
                    ariaLabel="More task actions"
                    ariaHasPopup="menu"
                    ariaExpanded={moreOpen}
                    onClick={() => setMoreOpen(!moreOpen)}
                  />
                }
              />
            </div>
          </div>
          <div ref={formArea}>
            {mode === "edit" ? (
              <SpeelForm
                key={`edit:${version}`}
                entity={task}
                mode="edit"
                sections={TASK_SECTIONS}
                onSaved={() => {
                  toast.success("Task saved");
                  setVersion((v) => v + 1);
                  backToView();
                  onChanged();
                }}
                onCancel={backToView}
              />
            ) : (
              <TaskView task={task} version={version} />
            )}
          </div>
          <TaskComments taskId={task.Id ?? 0} />
        </div>
      )}
    </SpeelPanel>
  );
};
