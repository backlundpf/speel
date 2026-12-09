import * as React from "react";
import {
  useOverlays,
  useSpeelUI,
  useUrlState,
  urlString,
  type SpeelEntityTableHandle,
} from "@speel/react";
import type { Project } from "../../../entities/Project";
import { Tasks } from "../../../entities/Tasks";
import { TASK_SECTIONS } from "./taskForm";
import { TaskList } from "./TaskList";
import { TaskDetailPanel } from "./TaskDetailPanel";
import { TaskBoard } from "./TaskBoard";

const toolbar: React.CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: 12,
  marginBottom: 12,
};

type Layout = "board" | "list";

/** A project's tasks, as a board or a list (`?tasks=list`), with each task's detail. */
export const TasksTab: React.FC<{ project: Project }> = ({ project }) => {
  const ui = useSpeelUI();
  const { showForm, toast } = useOverlays();
  const [{ tasks: layoutParam }, setLayout] = useUrlState({
    tasks: urlString(),
  });
  const layout: Layout = layoutParam === "list" ? "list" : "board";
  const [open, setOpen] = React.useState<Tasks | null>(null);
  const listRef = React.useRef<SpeelEntityTableHandle>(null);
  const [boardKey, setBoardKey] = React.useState(0);
  const changed = (): void => {
    setBoardKey((k) => k + 1);
    void listRef.current?.reload();
  };

  const newTask = async (): Promise<void> => {
    // Pre-set nav + FK: relationship fixup carries the project at save (nav wins).
    const draft = Object.assign(new Tasks(), {
      Project: project,
      ProjectId: project.Id ?? null,
      Status: "To Do",
    });
    const { action } = await showForm({
      surface: "panel",
      title: "New task",
      entity: draft,
      mode: "create",
      sections: TASK_SECTIONS,
    });
    if (action === "submit") {
      toast.success("Task created");
      changed();
    }
  };

  const layoutButton = (value: Layout, text: string): React.ReactElement => (
    <ui.Button
      text={text}
      appearance={layout === value ? "primary" : "subtle"}
      {...(layout === value ? { ariaCurrent: "true" as const } : {})}
      onClick={() => setLayout({ tasks: value === "list" ? "list" : null })}
    />
  );

  return (
    <>
      <div style={toolbar}>
        <ui.Button
          text="New task"
          appearance="primary"
          onClick={() => void newTask()}
        />
        <div
          role="group"
          aria-label="Layout"
          style={{ display: "flex", gap: 4 }}
        >
          {layoutButton("board", "Board")}
          {layoutButton("list", "List")}
        </div>
      </div>
      {layout === "list" ? (
        <TaskList
          projectId={project.Id ?? 0}
          tableRef={listRef}
          onOpen={setOpen}
          onChanged={changed}
        />
      ) : (
        <TaskBoard
          projectId={project.Id ?? 0}
          reloadKey={boardKey}
          onOpen={setOpen}
        />
      )}
      <TaskDetailPanel
        task={open}
        onClose={() => setOpen(null)}
        onChanged={changed}
      />
    </>
  );
};
