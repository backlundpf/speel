import * as React from "react";
import type { FormSection } from "@speel/react";
import { SpeelForm, SpeelPanel, useOverlays, useSpeelUI } from "@speel/react";
import type { Tasks } from "../../../entities/Tasks";
import { filledFields } from "../../shared/fields";
import { StatusPill } from "../../shared/StatusPill";
import { useConfirmDelete } from "../../shared/useConfirmDelete";
import { TASK_SECTIONS } from "./taskForm";
import { TaskComments } from "./TaskComments";
import { deleteTaskAsync } from "./deleteTask";

/** The panel header already shows these, so view mode leaves them out. */
const IN_HEADER = new Set(["Title", "Status"]);

/** View mode's sections: only fields that hold something, and only sections left with
 *  any. Edit mode shows the whole form. */
const viewSections = (task: Tasks): FormSection[] =>
  TASK_SECTIONS.map((s) => ({
    ...s,
    fields: filledFields(
      task,
      s.fields.filter((f) => !IN_HEADER.has(f)),
    ),
  })).filter((s) => s.fields.length > 0);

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
  const [mode, setMode] = React.useState<"view" | "edit">("view");
  const [moreOpen, setMoreOpen] = React.useState(false);
  // Bumped after a save: the entity changed in place, so the header and view re-read it.
  const [version, setVersion] = React.useState(0);
  React.useEffect(() => setMode("view"), [task]);

  // The app switches view and edit, so it places focus too: into the form's first field on
  // Edit, back onto Edit after Save or Cancel (the button it was on is gone by then).
  const formArea = React.useRef<HTMLDivElement>(null);
  const editButton = React.useRef<HTMLSpanElement>(null);
  const focusOnView = React.useRef(false);
  React.useEffect(() => {
    if (mode === "view") {
      if (!focusOnView.current) return undefined;
      focusOnView.current = false;
      editButton.current?.querySelector("button")?.focus();
      return undefined;
    }
    // The form renders its fields a frame or two after it mounts.
    let frame = 0;
    let tries = 0;
    const focusFirst = (): void => {
      const field = formArea.current?.querySelector<HTMLElement>(
        "input:not([type=hidden]):not([disabled]), textarea:not([disabled]), [role=combobox]",
      );
      if (field) field.focus();
      else if (++tries < 30) frame = requestAnimationFrame(focusFirst);
    };
    focusFirst();
    return () => cancelAnimationFrame(frame);
  }, [mode]);
  const backToView = (): void => {
    focusOnView.current = true;
    setMode("view");
  };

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

  const sections = task ? viewSections(task) : [];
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
                    onClick={() => setMode("edit")}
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
            ) : sections.length > 0 ? (
              <SpeelForm
                key={`view:${version}`}
                entity={task}
                mode="view"
                allowEdit={false}
                sections={sections}
              />
            ) : (
              <p className="pt-meta">Nothing else recorded yet.</p>
            )}
          </div>
          <TaskComments taskId={task.Id ?? 0} />
        </div>
      )}
    </SpeelPanel>
  );
};
