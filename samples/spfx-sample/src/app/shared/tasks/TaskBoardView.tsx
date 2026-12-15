import * as React from "react";
import { useSpeelUI } from "@speel/react";
import type { Tasks } from "../../../entities/Tasks";
import type { TaskStatus } from "../../../entities/taskStatuses";
import { dueState } from "../../projects/health";
import { shortDate } from "../dates";
import { HealthBadge } from "../HealthBadge";
import { PersonaName } from "../PersonaName";
import { boardColumns, matchesFilter } from "../../workspace/tasks/board";

export interface TaskBoardViewProps {
  tasks: readonly Tasks[];
  /** The filter box's text: cards whose title or assignee contains it. */
  filter?: string;
  /** Where a card shows: its status, or a move not yet saved. */
  statusOf?: (t: Tasks) => Tasks["Status"];
  /** A card's title opens its task. */
  onOpen: (t: Tasks) => void;
  /** A card dropped on a lane. Without it nothing can be dragged, and lanes take no drop. */
  onMove?: (t: Tasks, to: TaskStatus) => void;
  /** A card whose move is saving: it neither drags nor offers another move. */
  busy?: (id: number) => boolean;
  /** A card's own actions, beside its title. `neighbour` is a card left in its lane. */
  cardMenu?: (
    task: Tasks,
    lane: TaskStatus,
    neighbour: number | undefined,
  ) => React.ReactNode;
  /** The foot of a lane (To Do's Add task). */
  laneFoot?: (status: TaskStatus) => React.ReactNode;
  /** Each card's element as it mounts (null as it goes), for focus. */
  cardRef?: (id: number, el: HTMLDivElement | null) => void;
  /** Each lane's element as it mounts (null as it goes), for focus. */
  laneRef?: (status: TaskStatus, el: HTMLElement | null) => void;
  /** After the lanes, inside the board (the host's live region). */
  children?: React.ReactNode;
}

/**
 * Tasks as columns by status: each card with its assignee, due date and how it stands. A
 * host that can move tasks passes `onMove` (drag and drop) and a `cardMenu`; without them the
 * board only shows.
 */
export const TaskBoardView: React.FC<TaskBoardViewProps> = ({
  tasks,
  filter = "",
  statusOf = (t) => t.Status,
  onOpen,
  onMove,
  busy = () => false,
  cardMenu,
  laneFoot,
  cardRef,
  laneRef,
  children,
}) => {
  const ui = useSpeelUI();
  const [dropTarget, setDropTarget] = React.useState<TaskStatus | null>(null);

  const onDrop = (e: React.DragEvent, status: TaskStatus): void => {
    e.preventDefault();
    setDropTarget(null);
    const id = Number(e.dataTransfer.getData("text/plain"));
    const task = tasks.find((t) => t.Id === id);
    if (task) onMove?.(task, status);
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
          ref={(el) => laneRef?.(col.status, el)}
          // Focusable from script only: where focus goes when its last card is deleted.
          tabIndex={-1}
          aria-label={col.status}
          className="pt-lane"
          data-accent={col.status === "Blocked" ? "danger" : undefined}
          data-drop={dropTarget === col.status || undefined}
          {...(onMove
            ? {
                onDragOver: (e: React.DragEvent) => {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  setDropTarget(col.status);
                },
                onDragLeave: () => setDropTarget(null),
                onDrop: (e: React.DragEvent) => onDrop(e, col.status),
              }
            : {})}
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
            const saving = busy(id);
            const health = dueState(task.DueDate, col.status === "Done", today);
            return (
              <div
                key={id}
                ref={(el) => cardRef?.(id, el)}
                role="group"
                aria-label={title}
                aria-busy={saving || undefined}
                {...(onMove
                  ? {
                      draggable: !saving,
                      onDragStart: (e: React.DragEvent) => {
                        e.dataTransfer.setData("text/plain", String(id));
                        e.dataTransfer.effectAllowed = "move";
                      },
                    }
                  : {})}
                className="pt-task"
                data-busy={saving || undefined}
              >
                <div className="pt-task-head">
                  <span className="pt-task-title">
                    <ui.Link text={title} onClick={() => onOpen(task)} />
                  </span>
                  {cardMenu?.(task, col.status, neighbour)}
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
          {laneFoot?.(col.status)}
        </section>
      ))}
      {children}
    </div>
  );
};
