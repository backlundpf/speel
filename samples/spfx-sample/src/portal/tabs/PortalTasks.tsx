import * as React from "react";
import {
  SpeelPanel,
  useOverlays,
  useSpeelContext,
  useSpeelUI,
  useUrlState,
  urlString,
} from "@speel/react";
import type { Project } from "../../entities/Project";
import { Tasks } from "../../entities/Tasks";
import { errMsg } from "../../app/shared/errors";
import { StatusPill } from "../../app/shared/StatusPill";
import { TaskBoardView } from "../../app/shared/tasks/TaskBoardView";
import { TaskListView } from "../../app/shared/tasks/TaskListView";
import { TaskView } from "../../app/shared/tasks/TaskView";
import { TEAM_ONLY_FIELDS } from "../teamOnlyFields";

type Layout = "board" | "list";

/** The board's tasks, loaded once with their assignees. */
const PortalBoard: React.FC<{
  projectId: number;
  filter: string;
  onOpen: (t: Tasks) => void;
}> = ({ projectId, filter, onOpen }) => {
  const ui = useSpeelUI();
  const db = useSpeelContext();
  const { toast } = useOverlays();
  const [tasks, setTasks] = React.useState<Tasks[] | null>(null);
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    let live = true;
    db.set(Tasks)
      .where((t) => t.ProjectId.eq(projectId))
      .include((t) => t.AssignedTo)
      .toArrayAsync()
      .then((rows) => {
        if (live) setTasks(rows);
      })
      .catch((e) => {
        if (!live) return;
        toast.error(errMsg(e), { title: "Could not load tasks" });
        setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [db, projectId]);
  if (failed)
    return (
      <p className="pt-meta" role="alert">
        Could not load tasks.
      </p>
    );
  if (!tasks) return <ui.Spinner label="Loading tasks…" />;
  // No onMove and no card menu: the board only shows.
  return <TaskBoardView tasks={tasks} filter={filter} onOpen={onOpen} />;
};

/** A project's tasks, read-only: a board (no dragging) or a list (`?tasks=list`), and a
 *  task's fields in a panel. No comments. */
export const PortalTasks: React.FC<{ project: Project }> = ({ project }) => {
  const ui = useSpeelUI();
  const [{ tasks: layoutParam }, setLayout] = useUrlState({
    tasks: urlString(),
  });
  const layout: Layout = layoutParam === "list" ? "list" : "board";
  const [open, setOpen] = React.useState<Tasks | null>(null);
  const [filter, setFilter] = React.useState("");
  const projectId = project.Id ?? 0;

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
  const toggle = (
    <div role="group" aria-label="Layout" className="pt-toggles">
      {layoutButton("board", "Board", "GridViewMedium")}
      {layoutButton("list", "List", "BulletedList")}
    </div>
  );

  return (
    <>
      {layout === "list" ? (
        <TaskListView
          projectId={projectId}
          viewsId="portal-tasks"
          toolbar={toggle}
          onOpen={setOpen}
          rowActions={{ onView: setOpen }}
          emptyMessage="No tasks yet."
          omitFields={TEAM_ONLY_FIELDS}
        />
      ) : (
        <>
          <div className="pt-toolbar pt-section-toolbar">
            {toggle}
            <div className="pt-toolbar-end pt-filter">
              <ui.SearchBox
                value={filter}
                onChange={setFilter}
                placeholder="Filter by title or assignee"
                ariaLabel="Filter tasks"
              />
            </div>
          </div>
          <PortalBoard projectId={projectId} filter={filter} onOpen={setOpen} />
        </>
      )}
      <SpeelPanel
        open={open !== null}
        onOpenChange={(o) => {
          if (!o) setOpen(null);
        }}
        title={open ? open.Title?.trim() || "(Untitled task)" : "Task"}
        size="large"
      >
        {open && (
          <div className="pt-panel-body">
            <div className="pt-panel-head">
              <StatusPill status={open.Status} />
            </div>
            <TaskView task={open} omitFields={TEAM_ONLY_FIELDS} />
          </div>
        )}
      </SpeelPanel>
    </>
  );
};
