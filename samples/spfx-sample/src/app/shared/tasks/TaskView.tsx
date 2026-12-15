import * as React from "react";
import type { FormSection } from "@speel/react";
import { SpeelForm } from "@speel/react";
import type { Tasks } from "../../../entities/Tasks";
import { filledFields } from "../fields";
import { TASK_SECTIONS } from "../../workspace/tasks/taskForm";

/** A task's header already shows these, so the view leaves them out. */
const IN_HEADER = new Set(["Title", "Status"]);

/** The view's sections: only fields that hold something, and only sections left with any. */
const viewSections = (task: Tasks): FormSection[] =>
  TASK_SECTIONS.map((s) => ({
    ...s,
    fields: filledFields(
      task,
      s.fields.filter((f) => !IN_HEADER.has(f)),
    ),
  })).filter((s) => s.fields.length > 0);

/** A task's recorded fields, read-only. */
export const TaskView: React.FC<{
  task: Tasks;
  /** Bumped when the task is saved, so the view re-reads it. */
  version?: number;
}> = ({ task, version = 0 }) => {
  const sections = viewSections(task);
  return sections.length > 0 ? (
    <SpeelForm
      key={`view:${version}`}
      entity={task}
      mode="view"
      allowEdit={false}
      sections={sections}
    />
  ) : (
    <p className="pt-meta">Nothing else recorded yet.</p>
  );
};
