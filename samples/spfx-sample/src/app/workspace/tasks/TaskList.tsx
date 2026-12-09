import * as React from "react";
import {
  SpeelEntityTable,
  useOverlays,
  useSpeelUI,
  type SpeelEntityTableHandle,
} from "@speel/react";
import { Tasks } from "../../../entities/Tasks";
import { HEALTH_LABEL, dueState } from "../../projects/health";
import { useConfirmDelete } from "../../shared/useConfirmDelete";
import { TASK_SECTIONS } from "./taskForm";
import { deleteTaskAsync } from "./deleteTask";

/** A project's tasks as a table: sortable, searchable, exportable. */
export const TaskList: React.FC<{
  projectId: number;
  tableRef: React.RefObject<SpeelEntityTableHandle>;
  onOpen: (t: Tasks) => void;
  onChanged: () => void;
}> = ({ projectId, tableRef, onOpen, onChanged }) => {
  const ui = useSpeelUI();
  const { showForm, toast } = useOverlays();
  const confirmDelete = useConfirmDelete();
  const today = new Date();

  const edit = async (t: Tasks): Promise<void> => {
    const { action } = await showForm({
      title: `Edit: ${t.Title ?? ""}`,
      entity: t,
      mode: "edit",
      sections: TASK_SECTIONS,
    });
    if (action === "submit") {
      toast.success("Task saved");
      onChanged();
    }
  };
  const remove = async (t: Tasks): Promise<void> => {
    const deleted = await confirmDelete({
      title: "Delete task?",
      message: `"${t.Title ?? "This task"}" and its comments go to the site recycle bin.`,
      label: "Deleting task…",
      run: (scope) => deleteTaskAsync(scope, t.Id ?? 0),
      done: "Task deleted",
    });
    if (deleted) onChanged();
  };

  return (
    <div data-feature="tasks.list">
      <SpeelEntityTable
        ref={tableRef}
        of={Tasks}
        query={(s) =>
          s
            .where((t) => t.ProjectId.eq(projectId))
            .orderBy((t) => t.DueDate, "asc")
        }
        search={{ placeholder: "Search tasks" }}
        exportXlsx={{ fileNamePrefix: "tasks" }}
        columns={(t) => [
          t.Title.with({
            render: (r) => (
              <ui.Link
                text={r.Title?.trim() || "(Untitled task)"}
                onClick={() => onOpen(r)}
              />
            ),
          }),
          t.Status,
          t.AssignedTo,
          t.DueDate,
          {
            key: "due",
            header: "Due",
            render: (r) =>
              HEALTH_LABEL[dueState(r.DueDate, r.Status === "Done", today)],
          },
          t.EstimateHours.with({ align: "end" }),
        ]}
        rowActions={{
          onView: onOpen,
          onEdit: (t) => void edit(t),
          onDelete: (t) => void remove(t),
        }}
        emptyMessage="No tasks yet — add one."
        loadingMessage="Loading tasks…"
      />
    </div>
  );
};
