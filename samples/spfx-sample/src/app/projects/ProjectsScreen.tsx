import * as React from "react";
import {
  SpeelEntityTable,
  createEntitySharedViewStore,
  useIdentity,
  useOverlays,
  useSpeelContext,
  useSpeelUI,
  useTableViews,
  useUrlState,
  urlString,
  type AppDefaultView,
  type SpeelEntityTableHandle,
} from "@speel/react";
import { SHARED_VIEWS_LIST } from "@speel/core";
import { list } from "@speel/identity";
import { Project } from "../../entities/Project";
import { useAppRoute } from "../useAppRoute";
import { HEALTH_LABEL, projectHealth } from "./health";
import { StatusPill } from "../shared/StatusPill";
import { HealthBadge } from "../shared/HealthBadge";
import { PersonaName } from "../shared/PersonaName";
import { PROJECT_SECTIONS } from "./projectForm";
import { ProjectWorkspace } from "../workspace/ProjectWorkspace";
import { useConfirmDelete } from "../shared/useConfirmDelete";
import { deleteProjectAsync } from "./deleteProject";
import { hrefWith } from "../shared/href";
import { OPEN_PROJECT_STATUSES } from "./openProjects";

/** The portfolio's own views. The first is what a bare link opens. Priority and Description
 *  are off by default — the column chooser brings them back. */
const hideDescription = [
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

/** This page's URL naming one project, so a title opened in a new tab, or copied, lands on
 *  that project's workspace. */
const projectHref = (id: number): string =>
  hrefWith({ project: String(id), tab: null });

/** The portfolio: every project, in saved views, each opening its workspace. */
const Portfolio: React.FC = () => {
  const ui = useSpeelUI();
  const db = useSpeelContext();
  const identity = useIdentity();
  const { toast, showForm } = useOverlays();
  const confirmDelete = useConfirmDelete();
  const [, navigate] = useAppRoute();
  const [{ g }, setGroup] = useUrlState({ g: urlString() });
  const grouping: Grouping = isGrouping(g) ? g : "none";
  const tableRef = React.useRef<SpeelEntityTableHandle>(null);
  const [groupOpen, setGroupOpen] = React.useState(false);
  const reload = (): void => void tableRef.current?.reload();

  const sharedViewStore = React.useMemo(
    () =>
      createEntitySharedViewStore(db, {
        canPublish: async () =>
          identity
            ? identity.authorization.hasPermission(
                "addListItems",
                list(SHARED_VIEWS_LIST),
              )
            : false,
      }),
    [db, identity],
  );
  const views = useTableViews({
    tableId: "pj",
    defaultViews: DEFAULT_VIEWS,
    sharedViewStore,
  });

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
  // Deleting asks first, and takes the project's tasks, milestones, risks and files with it in one
  // scoped save; the project goes last, only once all of them have.
  const removeProject = async (p: Project): Promise<void> => {
    const deleted = await confirmDelete({
      title: "Delete project?",
      message: `"${p.Title ?? "This project"}" and its tasks, milestones, risks and files go to the site recycle bin. If any of them cannot be deleted, the project stays.`,
      label: "Deleting project…",
      run: (scope) => deleteProjectAsync(scope, idOf(p)),
      done: "Project deleted",
    });
    if (deleted) reload();
  };
  if (views.loading) return null; // the store decides the layout; do not flash the default

  const today = new Date();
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
            key: "health",
            header: "Health",
            render: (r) => <HealthBadge health={projectHealth(r, today)} />,
            exportValue: (r) => HEALTH_LABEL[projectHealth(r, today)],
            sortValue: (r) => (r.DueDate ? r.DueDate.getTime() : 0),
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
