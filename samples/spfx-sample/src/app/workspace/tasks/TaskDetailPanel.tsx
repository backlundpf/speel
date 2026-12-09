import * as React from "react";
import { SpeelForm, SpeelPanel, useOverlays } from "@speel/react";
import type { Tasks } from "../../../entities/Tasks";
import { TASK_SECTIONS } from "./taskForm";
import { TaskComments } from "./TaskComments";

/** One task, beside the work: its form (read first, edited in place) and its comments. */
export const TaskDetailPanel: React.FC<{
  task: Tasks | null;
  onClose: () => void;
  onChanged: () => void;
}> = ({ task, onClose, onChanged }) => {
  const { toast } = useOverlays();
  return (
    <SpeelPanel
      open={task !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={task?.Title ?? "Task"}
      size="large"
    >
      {task && (
        <div data-feature="task.detail">
          <SpeelForm
            entity={task}
            mode="view"
            allowEdit
            sections={TASK_SECTIONS}
            onSaved={() => {
              toast.success("Task saved");
              onChanged();
            }}
          />
          <TaskComments taskId={task.Id ?? 0} />
        </div>
      )}
    </SpeelPanel>
  );
};
