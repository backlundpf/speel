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
  background: "var(--muted, rgba(0, 0, 0, 0.04))",
  outline: target
    ? "2px dashed var(--ring, rgba(0, 0, 0, 0.4))"
    : "2px solid transparent",
  outlineOffset: -2,
});
const cardStyle: React.CSSProperties = {
  display: "grid",
  gap: 4,
  padding: 8,
  marginTop: 8,
  borderRadius: 4,
  border: "1px solid var(--border, rgba(0, 0, 0, 0.12))",
  background: "var(--card, #fff)",
  color: "var(--card-foreground, inherit)",
};
const visuallyHidden: React.CSSProperties = {
  position: "absolute",
  width: 1,
  height: 1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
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
 * back where it was and says so. A card waits for its own move to save before it moves
 * again; other cards move freely meanwhile.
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
  // An override goes only when its own card is re-read, never with a reload of the board:
  // a re-query hands back the tracked instance as it was, and other moves may be saving.
  const [moved, setMoved] = React.useState<Record<number, TaskStatus>>({});
  const [saving, setSaving] = React.useState<Record<number, true>>({});
  const [menuFor, setMenuFor] = React.useState<number | null>(null);
  const [dropTarget, setDropTarget] = React.useState<TaskStatus | null>(null);
  const [announcement, setAnnouncement] = React.useState("");
  const cards = React.useRef(new Map<number, HTMLDivElement>());
  // A card moved from its menu re-mounts in its new column, taking focus with it: this
  // puts focus back on that card's Move button once it has rendered there.
  const refocus = React.useRef<number | null>(null);
  const alive = React.useRef(true);
  React.useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );
  React.useEffect(() => {
    if (refocus.current === null) return;
    const card = cards.current.get(refocus.current);
    refocus.current = null;
    card
      ?.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')
      ?.focus();
  });

  const load = React.useCallback(async () => {
    const rows = await db
      .set(Tasks)
      .where((t) => t.ProjectId.eq(projectId))
      .include((t) => t.AssignedTo)
      .toArrayAsync();
    if (alive.current) setTasks(rows);
  }, [db, projectId]);

  React.useEffect(() => {
    load().catch((e) => {
      if (alive.current)
        toast.error(errMsg(e), { title: "Could not load tasks" });
    });
  }, [load, reloadKey]);

  if (!tasks) return <ui.Spinner label="Loading tasks…" />;

  const statusOf = (t: Tasks): Tasks["Status"] =>
    (t.Id !== undefined ? moved[t.Id] : undefined) ?? t.Status;

  const without = <V,>(rec: Record<number, V>, id: number) => {
    const next = { ...rec };
    delete next[id];
    return next;
  };

  const move = async (
    t: Tasks,
    to: TaskStatus,
    fromMenu = false,
  ): Promise<void> => {
    const id = t.Id;
    if (id === undefined || saving[id] || statusOf(t) === to) return;
    const title = t.Title?.trim() || "(Untitled task)";
    setMoved((m) => ({ ...m, [id]: to }));
    setSaving((p) => ({ ...p, [id]: true }));
    if (fromMenu) refocus.current = id;
    try {
      await moveTaskAsync(db, id, to);
    } catch (e) {
      if (!alive.current) return;
      setMoved((m) => without(m, id));
      setSaving((p) => without(p, id));
      if (fromMenu) refocus.current = id;
      toast.error(errMsg(e), { title: "Could not move task" });
      return;
    }
    if (!alive.current) return;
    setAnnouncement(`Moved "${title}" to ${to}.`);
    try {
      // The move saved through its own scope, and a scope does not refresh the shared
      // context: this context's instance still holds the old status until it is re-read.
      await db.entry(t).reload();
      if (alive.current) setMoved((m) => without(m, id));
    } catch (e) {
      // Saved all the same: the card keeps showing where it went.
      if (alive.current)
        toast.error(errMsg(e), {
          title: "Moved, but could not refresh the board",
        });
    } finally {
      if (alive.current) setSaving((p) => without(p, id));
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
            const busy = !!saving[id];
            const late =
              dueState(task.DueDate, col.status === "Done", today) === "late";
            return (
              <div
                key={id}
                ref={(el) => {
                  if (el) cards.current.set(id, el);
                  else cards.current.delete(id);
                }}
                role="group"
                aria-label={title}
                aria-busy={busy || undefined}
                draggable={!busy}
                onDragStart={(e) => {
                  e.dataTransfer.setData("text/plain", String(id));
                  e.dataTransfer.effectAllowed = "move";
                }}
                style={{
                  ...cardStyle,
                  cursor: busy ? "progress" : "grab",
                  opacity: busy ? 0.7 : 1,
                }}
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
                          // While its move saves, the card offers no other: the
                          // button itself stays enabled so it can hold focus.
                          disabled: busy || s === col.status,
                          onClick: () => void move(task, s, true),
                        })),
                      },
                    ]}
                    trigger={
                      <ui.IconButton
                        iconName="MoveToFolder"
                        title="Move task"
                        ariaLabel={`Move "${title}"`}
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
      <div role="status" aria-live="polite" style={visuallyHidden}>
        {announcement}
      </div>
    </div>
  );
};
