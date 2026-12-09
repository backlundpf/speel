import * as React from "react";
import { useOverlays, useSpeelContext, useSpeelUI } from "@speel/react";
import { TASK_STATUSES, Tasks, type TaskStatus } from "../../../entities/Tasks";
import { dueState } from "../../projects/health";
import { errMsg } from "../../shared/errors";
import { shortDate } from "../../shared/dates";
import { HealthBadge } from "../../shared/HealthBadge";
import { PersonaName } from "../../shared/PersonaName";
import { useConfirmDelete } from "../../shared/useConfirmDelete";
import { boardColumns, matchesFilter } from "./board";
import { moveTaskAsync } from "./moveTask";
import { deleteTaskAsync } from "./deleteTask";

/**
 * A project's tasks as columns by status. A card moves by drag and drop, or — without a
 * mouse — through its More menu's Move to section. Moves show at once and save behind; one that fails goes
 * back where it was and says so. A card waits for its own move to save before it moves
 * again; other cards move freely meanwhile.
 */
export const TaskBoard: React.FC<{
  projectId: number;
  /** Bumped by the owner when tasks change elsewhere (a new task, a saved detail). */
  reloadKey: number;
  /** The toolbar's filter box: cards whose title or assignee contains it. */
  filter: string;
  onOpen: (t: Tasks) => void;
  /** A lane's "Add task": a new task in that status. */
  onAdd: (status: TaskStatus) => void;
}> = ({ projectId, reloadKey, filter, onOpen, onAdd }) => {
  const ui = useSpeelUI();
  const db = useSpeelContext();
  const { toast } = useOverlays();
  const confirmDelete = useConfirmDelete();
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
  // puts focus back on that card's menu button once it has rendered there.
  const refocus = React.useRef<number | null>(null);
  // A deleted card takes focus with it: this sends focus to the lane it left (its Add task,
  // else the lane itself) once the card is gone. A neighbouring card goes via `refocus`.
  const refocusLane = React.useRef<TaskStatus | null>(null);
  const lanes = React.useRef(new Map<TaskStatus, HTMLElement>());
  const alive = React.useRef(true);
  React.useEffect(
    () => () => {
      alive.current = false;
    },
    [],
  );
  React.useEffect(() => {
    if (refocus.current !== null) {
      const card = cards.current.get(refocus.current);
      refocus.current = null;
      card
        ?.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')
        ?.focus();
    }
    if (refocusLane.current !== null) {
      const lane = lanes.current.get(refocusLane.current);
      refocusLane.current = null;
      (
        lane?.querySelector<HTMLElement>(".pt-lane-foot button") ?? lane
      )?.focus();
    }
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

  /** Deletes `t`; focus then goes to `next` (a card left in its lane), else to `lane`. */
  const remove = async (
    t: Tasks,
    lane: TaskStatus,
    next: number | undefined,
  ): Promise<void> => {
    const deleted = await confirmDelete({
      title: "Delete task?",
      message: `"${t.Title ?? "This task"}" and its comments go to the site recycle bin.`,
      label: "Deleting task…",
      run: (scope) => deleteTaskAsync(scope, t.Id ?? 0),
      done: "Task deleted",
    });
    if (deleted && alive.current) {
      if (next !== undefined) refocus.current = next;
      else refocusLane.current = lane;
      setTasks((rows) => rows && rows.filter((r) => r.Id !== t.Id));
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
    tasks
      .filter((t) => matchesFilter(t, filter))
      .map((t) => ({
        task: t,
        Title: t.Title,
        Status: statusOf(t),
        DueDate: t.DueDate,
      })),
  );

  return (
    <div data-feature="tasks.board" className="pt-board">
      {columns.map((col) => (
        <section
          key={col.status}
          ref={(el) => {
            if (el) lanes.current.set(col.status, el);
            else lanes.current.delete(col.status);
          }}
          // Focusable from script only: where focus goes when its last card is deleted.
          tabIndex={-1}
          aria-label={col.status}
          className="pt-lane"
          data-accent={col.status === "Blocked" ? "danger" : undefined}
          data-drop={dropTarget === col.status || undefined}
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            setDropTarget(col.status);
          }}
          onDragLeave={() => setDropTarget(null)}
          onDrop={(e) => onDrop(e, col.status)}
        >
          <h3 className="pt-lane-title">
            {col.status}{" "}
            <span className="pt-count">
              {col.tasks.length}
              <span className="pt-sr-only">
                {col.tasks.length === 1 ? " task" : " tasks"}
              </span>
            </span>
          </h3>
          {col.tasks.map(({ task }, i) => {
            const neighbour = (col.tasks[i + 1] ?? col.tasks[i - 1])?.task.Id;
            const id = task.Id ?? 0;
            const title = task.Title?.trim() || "(Untitled task)";
            const busy = !!saving[id];
            const health = dueState(task.DueDate, col.status === "Done", today);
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
                className="pt-task"
                data-busy={busy || undefined}
              >
                <div className="pt-task-head">
                  <span className="pt-task-title">
                    <ui.Link text={title} onClick={() => onOpen(task)} />
                  </span>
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
                      {
                        key: "task",
                        items: [
                          {
                            key: "open",
                            text: "Open",
                            iconName: "OpenPane",
                            onClick: () => onOpen(task),
                          },
                          {
                            key: "delete",
                            text: "Delete",
                            iconName: "Delete",
                            disabled: busy,
                            onClick: () =>
                              void remove(task, col.status, neighbour),
                          },
                        ],
                      },
                    ]}
                    trigger={
                      <ui.IconButton
                        iconName="More"
                        title="More"
                        ariaLabel={`More actions for "${title}"`}
                        ariaHasPopup="menu"
                        ariaExpanded={menuFor === id}
                        onClick={() => setMenuFor(menuFor === id ? null : id)}
                      />
                    }
                  />
                </div>
                {(task.AssignedTo?.Title ||
                  task.DueDate ||
                  health === "late" ||
                  health === "due-soon") && (
                  <div className="pt-task-meta">
                    <PersonaName person={task.AssignedTo} coinOnly />
                    {task.DueDate && (
                      <span className="pt-meta">
                        {shortDate(task.DueDate, today)}
                      </span>
                    )}
                    {(health === "late" || health === "due-soon") && (
                      <HealthBadge health={health} />
                    )}
                  </div>
                )}
              </div>
            );
          })}
          {col.status === "To Do" && (
            <div className="pt-lane-foot">
              <ui.Button
                text="Add task"
                iconName="Add"
                appearance="subtle"
                onClick={() => onAdd(col.status)}
              />
            </div>
          )}
        </section>
      ))}
      <div role="status" aria-live="polite" className="pt-sr-only">
        {announcement}
      </div>
    </div>
  );
};
