import * as React from "react";
import { folderFor } from "../access/accessModel";
import {
  SpeelEntityTable,
  useOverlays,
  useSpeelUI,
  useUrlState,
  urlString,
  type AppDefaultView,
  type SpeelEntityTableHandle,
} from "@speel/react";
import { Project } from "../../entities/Project";
import type { ProjectStatus } from "../../entities/ProjectStatus";
import { useAppRoute } from "../useAppRoute";
import { StatusPill } from "../shared/StatusPill";
import { PersonaName } from "../shared/PersonaName";
import { PROJECT_SECTIONS } from "./projectForm";
import { ProjectWorkspace } from "../workspace/ProjectWorkspace";
import { useConfirmDelete } from "../shared/useConfirmDelete";
import { deleteProjectAsync } from "./deleteProject";
import { hrefWith } from "../shared/href";
import { OPEN_PROJECT_STATUSES, isOpenProject } from "./openProjects";
import { usePortfolioStatuses } from "../status/usePortfolioStatuses";
import { useOpenMonths } from "../status/finalisedMonths";
import { monthShort } from "../status/months";
import { monthState } from "../status/statusRules";
import {
  healthRank,
  healthText,
  healthView,
  type HealthView,
} from "../status/reportedHealth";
import { ProjectHealthBadge } from "../status/ProjectHealthBadge";
import { useAppTableViews } from "../shared/useAppTableViews";

/** The portfolio's own views. The first is what a bare link opens. Program, Priority and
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

/** How the portfolio can fold its rows. Grouping is a table prop, not part of a view. */
const GROUPINGS = {
  none: { text: "None", fields: [] as string[] },
  status: { text: "Status", fields: ["Status"] },
  owner: { text: "Owner", fields: ["Owner"] },
  program: { text: "Program", fields: ["Program"] },
} as const;
type Grouping = keyof typeof GROUPINGS;
const isGrouping = (g: string | null): g is Grouping =>
  g !== null && g in GROUPINGS;

/** How far along a month's status is, for sorting: who owes one first. */
const MONTH_STATE_RANK: Record<string, number> = {
  None: 0,
  Draft: 1,
  Submitted: 2,
  Locked: 3,
  "—": 4,
};

/** This page's URL naming one project, so a title opened in a new tab, or copied, lands on
 *  that project's workspace. */
const projectHref = (id: number): string =>
  hrefWith({ project: String(id), tab: null });

/** The portfolio: every project, in saved views, each opening its workspace. */
const Portfolio: React.FC = () => {
  const ui = useSpeelUI();
  const { toast, showForm } = useOverlays();
  const confirmDelete = useConfirmDelete();
  const [, navigate] = useAppRoute();
  const [{ g }, setGroup] = useUrlState({ g: urlString() });
  const grouping: Grouping = isGrouping(g) ? g : "none";
  const tableRef = React.useRef<SpeelEntityTableHandle>(null);
  const [groupOpen, setGroupOpen] = React.useState(false);
  const reload = (): void => void tableRef.current?.reload();

  const views = useAppTableViews("pj", DEFAULT_VIEWS);
  const { byProject: statuses, failed: statusesFailed } =
    usePortfolioStatuses();
  const today = new Date();
  // The newest open month: the one statuses are owed for now.
  const month = useOpenMonths(today)?.[0];

  const idOf = (p: Project): number => p.Id ?? 0; // a loaded row always has its Id

  // Opening a project is a place to go Back from: the workspace replaces the portfolio.
  const openProject = (p: Project): void =>
    navigate({ project: idOf(p), tab: undefined });

  const createProject = async (): Promise<void> => {
    const { action } = await showForm({
      surface: "modal",
      title: "New project",
      entity: new Project(),
      mode: "create",
      sections: PROJECT_SECTIONS,
      // A customer project lives in its customer's folder (the nav, once chosen, carries it).
      folder: (e) => folderFor({ CustomerId: e.Customer?.Id ?? e.CustomerId }),
    });
    if (action === "submit") {
      toast.success("Project created");
      reload();
    }
  };
  const editProject = async (p: Project): Promise<void> => {
    const { action } = await showForm({
      title: `Edit: ${p.Title ?? ""}`,
      entity: p,
      mode: "edit",
      sections: PROJECT_SECTIONS,
    });
    if (action === "submit") {
      toast.success("Project saved");
      reload();
    }
  };
  // Deleting asks first, and takes the project's tasks, milestones, risks, statuses and files
  // with it, through a scope, in saves from the bottom up; the project goes last, only once all
  // of them have.
  const removeProject = async (p: Project): Promise<void> => {
    const deleted = await confirmDelete({
      title: "Delete project?",
      message: `"${p.Title ?? "This project"}" and its tasks, milestones, risks, statuses and files go to the site recycle bin. If any of them cannot be deleted, the project stays.`,
      label: "Deleting project…",
      run: (scope) => deleteProjectAsync(scope, idOf(p)),
      done: "Project deleted",
    });
    if (deleted) reload();
  };
  if (views.loading) return null; // the store decides the layout; do not flash the default

  const statusesOf = (p: Project): ProjectStatus[] =>
    statuses?.get(idOf(p)) ?? [];
  const healthOf = (p: Project): HealthView =>
    healthView(p, statusesOf(p), today);
  // None, Draft, Submitted or Locked for an open project; "—" for one that owes nothing, or
  // when the statuses could not load (not known is not None).
  const owed = (p: Project): string =>
    month && !statusesFailed && isOpenProject(p.Status)
      ? monthState(statusesOf(p), month)
      : "—";
  // The section template's one toolbar row, in the table's own toolbar slot: the main
  // action and how the rows are arranged on the left; search, filters and icons after.
  const toolbar = (
    <>
      <span data-feature="project.form">
        <ui.Button
          text="New project"
          iconName="Add"
          appearance="primary"
          onClick={() => void createProject()}
        />
      </span>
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
        toolbar={toolbar}
        {...views.table}
        columnChooser
        search={{ placeholder: "Search projects" }}
        exportXlsx={{ fileNamePrefix: "projects" }}
        exportCsv={{ fileNamePrefix: "projects" }}
        print={{ title: "Projects" }}
        {...(grouping !== "none"
          ? { groupBy: [...GROUPINGS[grouping].fields] }
          : {})}
        columns={(p) => [
          // The title opens the project's workspace. It is a real link to this page with
          // ?project=<id>, so the link's own menu (or a middle click) opens it in a new tab.
          p.Title.with({
            render: (r) => (
              <ui.Link
                href={projectHref(idOf(r))}
                // An empty title would leave the link with no text and no name.
                text={r.Title?.trim() || "(Untitled project)"}
                onClick={() => openProject(r)}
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
            // Custom columns hold their width by default; these two give way like text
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
          {
            // Who still owes this month's status.
            key: "monthStatus",
            shrink: 1,
            header: month
              ? `${monthShort(month, today)} status`
              : "Month status",
            render: (r) => {
              if (!statuses) return null;
              const state = owed(r);
              return state === "None" || state === "—" ? (
                <span className="pt-meta">{state}</span>
              ) : (
                <StatusPill status={state} />
              );
            },
            exportValue: (r) => (statuses ? owed(r) : ""),
            sortValue: (r) => MONTH_STATE_RANK[owed(r)] ?? 4,
          },
          p.Owner.with({
            render: (r) => <PersonaName person={r.Owner} />,
          }),
          p.Program,
          p.DueDate,
          p.Budget.with({ align: "end" }),
          p.Priority,
          p.Description.with({ wrap: true }),
        ]}
        rowActions={{
          onEdit: (p) => void editProject(p),
          onDelete: (p) => void removeProject(p),
        }}
        emptyMessage="No projects match — try another view, or create one."
        loadingMessage="Loading projects…"
      />
    </div>
  );
};

/** The Projects screen: the portfolio, or — when the URL names one — a project's workspace. */
export const ProjectsScreen: React.FC = () => {
  const [route] = useAppRoute();
  return route.project !== undefined ? (
    <ProjectWorkspace key={route.project} projectId={route.project} />
  ) : (
    <Portfolio />
  );
};
