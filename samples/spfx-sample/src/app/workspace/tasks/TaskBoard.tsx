import * as React from "react";
import { useOverlays, useSpeelContext, useSpeelUI } from "@speel/react";
import { TASK_STATUSES, Tasks, type TaskStatus } from "../../../entities/Tasks";
import { dueState } from "../../projects/health";
import { errMsg } from "../../shared/errors";
import { boardColumns } from "./board";
import { moveTaskAsync } from "./moveTask";

const grid: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: `repeat(${TASK_STATUSES.length}, minmax(200px, 1fr))`,
  gap: 12,
  overflowX: "auto",
  alignItems: "start",
};
const columnStyle = (target: boolean): React.CSSProperties => ({
  minHeight: 160,
  padding: 8,
  borderRadius: 6,
  background: "rgba(0, 0, 0, 0.04)",
  outline: target ? "2px dashed rgba(0, 0, 0, 0.4)" : "2px solid transparent",
  outlineOffset: -2,
});
const cardStyle: React.CSSProperties = {
  display: "grid",
  gap: 4,
  padding: 8,
  marginTop: 8,
  borderRadius: 4,
  border: "1px solid rgba(0, 0, 0, 0.12)",
  background: "#fff",
  cursor: "grab",
};
const cardHead: React.CSSProperties = {
  display: "flex",
  alignItems: "flex-start",
  justifyContent: "space-between",
  gap: 4,
};
const cardMeta: React.CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  gap: 8,
  fontSize: 12,
  opacity: 0.8,
};

/**
 * A project's tasks as columns by status. A card moves by drag and drop, or — without a
 * mouse — through its Move menu. Moves show at once and save behind; one that fails goes
 * back where it was and says so.
 */
export const TaskBoard: React.FC<{
  projectId: number;
  /** Bumped by the owner when tasks change elsewhere (a new task, a saved detail). */
  reloadKey: number;
  onOpen: (t: Tasks) => void;
}> = ({ projectId, reloadKey, onOpen }) => {
  const ui = useSpeelUI();
  const db = useSpeelContext();
  const { toast } = useOverlays();
  const [tasks, setTasks] = React.useState<Tasks[] | null>(null);
  // Moves shown before they are saved. The loaded entities are tracked by the shared
  // context, so they are never edited in place: a failed move must leave nothing pending.
  const [moved, setMoved] = React.useState<Record<number, TaskStatus>>({});
  const [menuFor, setMenuFor] = React.useState<number | null>(null);
  const [dropTarget, setDropTarget] = React.useState<TaskStatus | null>(null);

  const load = React.useCallback(async () => {
    const rows = await db
      .set(Tasks)
      .where((t) => t.ProjectId.eq(projectId))
      .include((t) => t.AssignedTo)
      .toArrayAsync();
    setTasks(rows);
    setMoved({});
  }, [db, projectId]);

  React.useEffect(() => {
    load().catch((e) =>
      toast.error(errMsg(e), { title: "Could not load tasks" }),
    );
  }, [load, reloadKey]);

  if (!tasks) return <ui.Spinner label="Loading tasks…" />;

  const statusOf = (t: Tasks): Tasks["Status"] =>
    (t.Id !== undefined ? moved[t.Id] : undefined) ?? t.Status;

  const move = async (t: Tasks, to: TaskStatus): Promise<void> => {
    const id = t.Id;
    if (id === undefined || statusOf(t) === to) return;
    setMoved((m) => ({ ...m, [id]: to }));
    try {
      await moveTaskAsync(db, id, to);
      // The move saved through its own scope, and a scope does not refresh the shared
      // context: this context's instance still holds the old status until it is re-read.
      await db.entry(t).reload();
      await load();
    } catch (e) {
      setMoved((m) => {
        const next = { ...m };
        delete next[id];
        return next;
      });
      toast.error(errMsg(e), { title: "Could not move task" });
    }
  };

  const onDrop = (e: React.DragEvent, status: TaskStatus): void => {
    e.preventDefault();
    setDropTarget(null);
    const id = Number(e.dataTransfer.getData("text/plain"));
    const task = tasks.find((t) => t.Id === id);
    if (task) void move(task, status);
  };

  const today = new Date();
  const columns = boardColumns(
    tasks.map((t) => ({
      task: t,
      Title: t.Title,
      Status: statusOf(t),
      DueDate: t.DueDate,
    })),
  );

  return (
    <div data-feature="tasks.board" style={grid}>
      {columns.map((col) => (
        <section
          key={col.status}
          aria-label={col.status}
          style={columnStyle(dropTarget === col.status)}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            setDropTarget(col.status);
          }}
          onDragLeave={() => setDropTarget(null)}
          onDrop={(e) => onDrop(e, col.status)}
        >
          <h3 style={{ margin: 0, fontSize: 14 }}>
            {col.status} ({col.tasks.length})
          </h3>
          {col.tasks.map(({ task }) => {
            const id = task.Id ?? 0;
            const title = task.Title?.trim() || "(Untitled task)";
            const late =
              dueState(task.DueDate, col.status === "Done", today) === "late";
            return (
              <div
                key={id}
                role="group"
                aria-label={title}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", String(id));
                  e.dataTransfer.effectAllowed = "move";
                }}
                style={cardStyle}
              >
                <div style={cardHead}>
                  <ui.Link text={title} onClick={() => onOpen(task)} />
                  <ui.Menu
                    open={menuFor === id}
                    onOpenChange={(o) => setMenuFor(o ? id : null)}
                    sections={[
                      {
                        key: "move",
                        title: "Move to",
                        items: TASK_STATUSES.map((s) => ({
                          key: s,
                          text: s,
                          checked: s === col.status,
                          disabled: s === col.status,
                          onClick: () => void move(task, s),
                        })),
                      },
                    ]}
                    trigger={
                      <ui.IconButton
                        iconName="MoveToFolder"
                        title="Move task"
                        ariaHasPopup="menu"
                        ariaExpanded={menuFor === id}
                        onClick={() => setMenuFor(menuFor === id ? null : id)}
                      />
                    }
                  />
                </div>
                <div style={cardMeta}>
                  {task.AssignedTo?.Title && (
                    <span>{task.AssignedTo.Title}</span>
                  )}
                  {task.DueDate && (
                    <span>Due {task.DueDate.toLocaleDateString()}</span>
                  )}
                  {late && <strong>Late</strong>}
                </div>
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
};
