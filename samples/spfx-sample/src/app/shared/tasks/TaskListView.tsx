import * as React from "react";
import { withoutFields } from "../omitFields";
import {
  SpeelEntityTable,
  useSpeelUI,
  type AppDefaultView,
  type SpeelEntityTableHandle,
  type SpeelEntityTableProps,
} from "@speel/react";
import { Tasks } from "../../../entities/Tasks";
import { HEALTH_LABEL, dueState } from "../../projects/health";
import { StatusPill } from "../StatusPill";
import { HealthBadge } from "../HealthBadge";
import { PersonaName } from "../PersonaName";
import { useAppTableViews } from "../useAppTableViews";

export interface TaskListViewProps {
  projectId: number;
  /** The toolbar row's lead: the host's main action and view toggle. */
  toolbar?: React.ReactNode;
  /** A title opens its task. */
  onOpen: (t: Tasks) => void;
  rowActions?: SpeelEntityTableProps<Tasks>["rowActions"];
  /** With an id, the table keeps saved views under it; without, it has none. */
  viewsId?: string;
  emptyMessage: string;
  tableRef?: React.Ref<SpeelEntityTableHandle>;
  /** Fields this host never shows: their columns are left out (and so out of exports). */
  omitFields?: readonly string[];
}

/** Saved views a task table starts with. */
const DEFAULT_VIEWS: readonly AppDefaultView[] = [
  { name: "All tasks", descriptor: { columns: [] } },
  {
    name: "Open tasks",
    descriptor: {
      columns: [],
      filters: {
        Status: {
          kind: "select",
          selected: ["To Do", "In Progress", "Blocked"],
        },
      },
    },
  },
];

type TableViews = ReturnType<typeof useAppTableViews>;

/** The table itself, with or without saved views. */
const TaskTable: React.FC<TaskListViewProps & { views?: TableViews }> = ({
  projectId,
  toolbar,
  onOpen,
  rowActions,
  emptyMessage,
  tableRef,
  omitFields,
  views,
}) => {
  const ui = useSpeelUI();
  const today = new Date();
  const lead =
    views === undefined ? (
      toolbar
    ) : (
      <>
        {toolbar}
        {views.picker}
      </>
    );
  return (
    <div data-feature="tasks.list">
      <SpeelEntityTable
        ref={tableRef}
        of={Tasks}
        width="100%"
        {...(lead ? { toolbar: lead } : {})}
        {...(views ? views.table : {})}
        query={(s) =>
          s
            .where((t) => t.ProjectId.eq(projectId))
            .orderBy((t) => t.DueDate, "asc")
        }
        search={{ placeholder: "Search tasks" }}
        exportXlsx={{ fileNamePrefix: "tasks" }}
        columns={(t) =>
          withoutFields(
            [
              t.Title.with({
                render: (r) => (
                  <ui.Link
                    text={r.Title?.trim() || "(Untitled task)"}
                    onClick={() => onOpen(r)}
                  />
                ),
              }),
              t.Status.with({
                render: (r) => <StatusPill status={r.Status} />,
              }),
              t.AssignedTo.with({
                render: (r) => <PersonaName person={r.AssignedTo} />,
              }),
              t.DueDate,
              {
                key: "due",
                header: "Due",
                render: (r) => (
                  <HealthBadge
                    health={dueState(r.DueDate, r.Status === "Done", today)}
                  />
                ),
                exportValue: (r) =>
                  HEALTH_LABEL[dueState(r.DueDate, r.Status === "Done", today)],
              },
              t.EstimateHours.with({ align: "end" }),
            ],
            omitFields,
          )
        }
        {...(rowActions ? { rowActions } : {})}
        emptyMessage={emptyMessage}
        loadingMessage="Loading tasks…"
      />
    </div>
  );
};

/** The table under saved views: nothing until the store has decided the layout. */
const TaskTableWithViews: React.FC<TaskListViewProps & { viewsId: string }> = (
  props,
) => {
  const views = useAppTableViews(props.viewsId, DEFAULT_VIEWS);
  if (views.loading) return null;
  return <TaskTable {...props} views={views} />;
};

/** A project's tasks as a table: sortable, searchable, exportable. */
export const TaskListView: React.FC<TaskListViewProps> = (props) =>
  props.viewsId !== undefined ? (
    <TaskTableWithViews {...props} viewsId={props.viewsId} />
  ) : (
    <TaskTable {...props} />
  );
