import * as React from "react";
import type { FormSection } from "@speel/react";
import { SpeelForm } from "@speel/react";
import type { Tasks } from "../../../entities/Tasks";
import { filledFields } from "../fields";
import { withoutFields } from "../omitFields";
import { TASK_SECTIONS } from "../../workspace/tasks/taskForm";

/** A task's header already shows these, so the view leaves them out. */
const IN_HEADER = new Set(["Title", "Status"]);

/** The view's sections: only fields that hold something, and only sections left with any. */
const viewSections = (
  task: Tasks,
  omit: readonly string[] | undefined,
): FormSection[] =>
  TASK_SECTIONS.map((s) => ({
    ...s,
    fields: filledFields(
      task,
      withoutFields(s.fields, omit).filter((f) => !IN_HEADER.has(f)),
    ),
  })).filter((s) => s.fields.length > 0);

/** A task's recorded fields, read-only. */
export const TaskView: React.FC<{
  task: Tasks;
  /** Bumped when the task is saved, so the view re-reads it. */
  version?: number;
  /** Fields this host never shows. */
  omitFields?: readonly string[];
}> = ({ task, version = 0, omitFields }) => {
  const sections = viewSections(task, omitFields);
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
