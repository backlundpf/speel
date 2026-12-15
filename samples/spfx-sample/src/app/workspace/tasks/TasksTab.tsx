import * as React from "react";
import { placement } from "../../access/accessModel";
import {
  useOverlays,
  useSpeelUI,
  useUrlState,
  urlString,
  type SpeelEntityTableHandle,
} from "@speel/react";
import type { Project } from "../../../entities/Project";
import { Tasks, type TaskStatus } from "../../../entities/Tasks";
import { TASK_SECTIONS } from "./taskForm";
import { TaskList } from "./TaskList";
import { TaskDetailPanel } from "./TaskDetailPanel";
import { TaskBoard } from "./TaskBoard";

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
  const [filter, setFilter] = React.useState("");
  const changed = (): void => {
    setBoardKey((k) => k + 1);
    void listRef.current?.reload();
  };

  const newTask = async (status: TaskStatus = "To Do"): Promise<void> => {
    // Pre-set nav + FK: relationship fixup carries the project at save (nav wins).
    const draft = Object.assign(new Tasks(), {
      Project: project,
      ProjectId: project.Id ?? null,
      Status: status,
    });
    const { action } = await showForm({
      surface: "panel",
      title: "New task",
      entity: draft,
      mode: "create",
      sections: TASK_SECTIONS,
      ...placement(project),
    });
    if (action === "submit") {
      toast.success("Task created");
      changed();
    }
  };

  // How the tasks are shown, not where the user is: a toggled pair. Buttons with text and
  // `aria-current` (the adapter's icon button exposes no pressed state yet).
  const layoutButton = (
    value: Layout,
    text: string,
    iconName: string,
  ): React.ReactElement => (
    <span className="pt-toggle" data-on={layout === value || undefined}>
      <ui.Button
        text={text}
        iconName={iconName}
        appearance="subtle"
        {...(layout === value ? { ariaCurrent: "true" as const } : {})}
        onClick={() => setLayout({ tasks: value === "list" ? "list" : null })}
      />
    </span>
  );
  // The main action and the view toggle lead the toolbar row (the list puts them in its
  // table's toolbar slot, beside its own search).
  const lead = (
    <>
      <ui.Button
        text="New task"
        iconName="Add"
        appearance="primary"
        onClick={() => void newTask()}
      />
      <div role="group" aria-label="Layout" className="pt-toggles">
        {layoutButton("board", "Board", "GridViewMedium")}
        {layoutButton("list", "List", "BulletedList")}
      </div>
    </>
  );

  return (
    <>
      {layout === "list" ? (
        <TaskList
          projectId={project.Id ?? 0}
          tableRef={listRef}
          toolbar={lead}
          onOpen={setOpen}
          onChanged={changed}
        />
      ) : (
        <>
          <div className="pt-toolbar pt-section-toolbar">
            {lead}
            <div className="pt-toolbar-end pt-filter">
              <ui.SearchBox
                value={filter}
                onChange={setFilter}
                placeholder="Filter by title or assignee"
                ariaLabel="Filter tasks"
              />
            </div>
          </div>
          <TaskBoard
            projectId={project.Id ?? 0}
            reloadKey={boardKey}
            filter={filter}
            onOpen={setOpen}
            onAdd={(status) => void newTask(status)}
          />
        </>
      )}
      <TaskDetailPanel
        task={open}
        onClose={() => setOpen(null)}
        onChanged={changed}
      />
    </>
  );
};
