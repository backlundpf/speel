import * as React from "react";
import { withoutFields } from "./omitFields";
import {
  SpeelEntityTable,
  useSpeelUI,
  useUrlState,
  urlString,
  type AppDefaultView,
  type ColumnDescriptor,
  type SpeelEntityTableHandle,
  type SpeelEntityTableProps,
} from "@speel/react";
import { Project } from "../../entities/Project";
import type { ProjectStatus } from "../../entities/ProjectStatus";
import { StatusPill } from "./StatusPill";
import { PersonaName } from "./PersonaName";
import { hrefWith } from "./href";
import { useAppTableViews } from "./useAppTableViews";
import { OPEN_PROJECT_STATUSES } from "../projects/openProjects";
import {
  healthRank,
  healthText,
  healthView,
  type HealthView,
} from "../status/reportedHealth";
import { ProjectHealthBadge } from "../status/ProjectHealthBadge";

/** A projects table's own views. The first is what a bare link opens. Program, Priority and
 *  Description are off by default, so the view fits a laptop's 894px column without scrolling
 *  sideways; the column chooser brings them back, and Group: Program still groups by it. */
const hideDescription = [
  { key: "Program", hidden: true },
  { key: "Priority", hidden: true },
  { key: "Description", hidden: true },
];
const DEFAULT_VIEWS: readonly AppDefaultView[] = [
  {
    name: "Open projects",
    descriptor: {
      columns: hideDescription,
      filters: {
        Status: { kind: "select", selected: [...OPEN_PROJECT_STATUSES] },
      },
    },
  },
  { name: "All projects", descriptor: { columns: hideDescription } },
  {
    name: "Completed",
    descriptor: {
      columns: hideDescription,
      filters: { Status: { kind: "select", selected: ["Complete"] } },
    },
  },
];

/** How the table can fold its rows. Grouping is a table prop, not part of a view. */
const GROUPINGS = {
  none: { text: "None", fields: [] as string[] },
  status: { text: "Status", fields: ["Status"] },
  owner: { text: "Owner", fields: ["Owner"] },
  program: { text: "Program", fields: ["Program"] },
} as const;
type Grouping = keyof typeof GROUPINGS;
const isGrouping = (g: string | null): g is Grouping =>
  g !== null && g in GROUPINGS;

/** This page's URL naming one project, so a title opened in a new tab, or copied, lands on
 *  that project's workspace. */
const projectHref = (id: number): string =>
  hrefWith({ project: String(id), tab: null });

export interface ProjectsTableProps {
  /** Whose saved views these are: each table keeps its own. */
  viewsId: string;
  /** Each project's statuses by id, for Health; null until loaded. */
  statusesByProject: ReadonlyMap<number, ProjectStatus[]> | null;
  /** Narrows the rows SharePoint returns. */
  query?: SpeelEntityTableProps<Project>["query"];
  /** Columns after Health. */
  extraColumns?: readonly ColumnDescriptor<Project>[];
  /** The toolbar row's main action, before the views and grouping. */
  toolbar?: React.ReactNode;
  rowActions?: SpeelEntityTableProps<Project>["rowActions"];
  /** A title opens its project. */
  onOpen: (p: Project) => void;
  emptyMessage: string;
  tableRef?: React.Ref<SpeelEntityTableHandle>;
  /** Fields this host never shows: their columns are left out (and so out of exports). */
  omitFields?: readonly string[];
}

/** Projects in saved views, each title opening its workspace: health, owner, dates. */
export const ProjectsTable: React.FC<ProjectsTableProps> = ({
  viewsId,
  statusesByProject: statuses,
  query,
  extraColumns = [],
  toolbar,
  rowActions,
  onOpen,
  emptyMessage,
  tableRef,
  omitFields,
}) => {
  const ui = useSpeelUI();
  const [{ g }, setGroup] = useUrlState({ g: urlString() });
  const grouping: Grouping = isGrouping(g) ? g : "none";
  const [groupOpen, setGroupOpen] = React.useState(false);
  const views = useAppTableViews(viewsId, DEFAULT_VIEWS);
  const today = new Date();

  if (views.loading) return null; // the store decides the layout; do not flash the default

  const idOf = (p: Project): number => p.Id ?? 0; // a loaded row always has its Id
  const healthOf = (p: Project): HealthView =>
    healthView(p, statuses?.get(idOf(p)) ?? [], today);

  // The section template's one toolbar row, in the table's own toolbar slot: the main
  // action and how the rows are arranged on the left; search, filters and icons after.
  const toolbarRow = (
    <>
      {toolbar}
      <span data-feature="portfolio.views">{views.picker}</span>
      <ui.Menu
        open={groupOpen}
        onOpenChange={setGroupOpen}
        sections={[
          {
            key: "group",
            title: "Group by",
            items: (Object.keys(GROUPINGS) as Grouping[]).map((key) => ({
              key,
              text: GROUPINGS[key].text,
              checked: key === grouping,
              onClick: () => setGroup({ g: key === "none" ? null : key }),
            })),
          },
        ]}
        trigger={
          <ui.Button
            text={`Group: ${GROUPINGS[grouping].text}`}
            iconName="GroupList"
            appearance="subtle"
            ariaHasPopup="menu"
            ariaExpanded={groupOpen}
            onClick={() => setGroupOpen(!groupOpen)}
          />
        }
      />
    </>
  );
  return (
    <div data-feature="portfolio.table">
      <SpeelEntityTable
        ref={tableRef}
        of={Project}
        width="100%"
        toolbar={toolbarRow}
        {...views.table}
        {...(query ? { query } : {})}
        columnChooser
        search={{ placeholder: "Search projects" }}
        exportXlsx={{ fileNamePrefix: "projects" }}
        exportCsv={{ fileNamePrefix: "projects" }}
        print={{ title: "Projects" }}
        {...(grouping !== "none"
          ? { groupBy: [...GROUPINGS[grouping].fields] }
          : {})}
        columns={(p) =>
          withoutFields(
            [
              // The title opens the project's workspace. It is a real link to this page with
              // ?project=<id>, so the link's own menu (or a middle click) opens it in a new tab.
              p.Title.with({
                render: (r) => (
                  <ui.Link
                    href={projectHref(idOf(r))}
                    // An empty title would leave the link with no text and no name.
                    text={r.Title?.trim() || "(Untitled project)"}
                    onClick={() => onOpen(r)}
                  />
                ),
              }),
              p.Status.with({
                render: (r) => <StatusPill status={r.Status} />,
              }),
              {
                // The latest submitted status's RAG, else the schedule's health; nothing until
                // the statuses load, so the schedule never flashes first.
                key: "health",
                header: "Health",
                // Custom columns hold their width by default; these give way like text
                // columns, so the default view fits a laptop's column.
                shrink: 1,
                render: (r) =>
                  statuses ? (
                    <ProjectHealthBadge view={healthOf(r)} today={today} />
                  ) : null,
                // Nothing until the statuses load, as the cell shows.
                exportValue: (r) =>
                  statuses ? healthText(healthOf(r), today) : "",
                sortValue: (r) => healthRank(healthOf(r)),
              },
              ...extraColumns,
              p.Owner.with({
                render: (r) => <PersonaName person={r.Owner} />,
              }),
              p.Program,
              p.DueDate,
              p.Budget.with({ align: "end" }),
              p.Priority,
              p.Description.with({ wrap: true }),
            ],
            omitFields,
          )
        }
        {...(rowActions ? { rowActions } : {})}
        emptyMessage={emptyMessage}
        loadingMessage="Loading projects…"
      />
    </div>
  );
};
