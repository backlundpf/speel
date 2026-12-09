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
import { ProjectArtifact } from "../../entities/ProjectArtifact";
import { useAppRoute } from "../useAppRoute";
import { HEALTH_LABEL, projectHealth } from "./health";
import { PROJECT_SECTIONS } from "./projectForm";

const OPEN_STATUSES = ["Planning", "Active", "On Hold"];

/** The portfolio's own views. The first is what a bare link opens. Description is off by
 *  default — the column chooser brings it back. */
const hideDescription = [{ key: "Description", hidden: true }];
const DEFAULT_VIEWS: readonly AppDefaultView[] = [
  {
    name: "Open projects",
    descriptor: {
      columns: hideDescription,
      filters: { Status: { kind: "select", selected: OPEN_STATUSES } },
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
  none: { text: "No grouping", fields: [] as string[] },
  status: { text: "Status", fields: ["Status"] },
  owner: { text: "Owner", fields: ["Owner"] },
  program: { text: "Program", fields: ["Program"] },
} as const;
type Grouping = keyof typeof GROUPINGS;
const isGrouping = (g: string | null): g is Grouping =>
  g !== null && g in GROUPINGS;

/** This page's URL naming one project, so a title opened in a new tab, or copied, lands on
 *  the app with that project open. */
const projectHref = (id: number): string => {
  const url = new URL(window.location.href);
  url.searchParams.set("project", String(id));
  return url.toString();
};

const errMsg = (e: unknown): string =>
  e instanceof Error ? e.message : String(e);

const toolbarRow: React.CSSProperties = {
  display: "flex",
  alignItems: "flex-end",
  flexWrap: "wrap",
  gap: 12,
};

/** The portfolio: every project, in saved views, with the project form behind each row. */
export const ProjectsScreen: React.FC = () => {
  const ui = useSpeelUI();
  const db = useSpeelContext();
  const identity = useIdentity();
  const { toast, tasks, showForm, showDocumentForm, confirm } = useOverlays();
  const [route, navigate] = useAppRoute();
  const [{ g }, setGroup] = useUrlState({ g: urlString() });
  const grouping: Grouping = isGrouping(g) ? g : "none";
  const tableRef = React.useRef<SpeelEntityTableHandle>(null);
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

  // Opening a project names it in the URL for as long as its view is up (`showForm`
  // resolves when the view closes), so the address bar is always the open project's link.
  const openProject = (p: Project): void => {
    navigate({ project: idOf(p) });
    showForm({
      surface: "modal",
      title: p.Title ?? "Project",
      entity: p,
      mode: "view",
      sections: PROJECT_SECTIONS,
    })
      .then(() => navigate({ project: undefined }))
      .catch((e) => toast.error(errMsg(e)));
  };

  // Arriving with ?project=<id>: load that project and open it. Mount-only on purpose —
  // after that the URL follows the open view, not the other way round. An id that matches
  // nothing is dropped quietly; a load that fails says so.
  React.useEffect(() => {
    const id = route.project;
    if (id === undefined) return;
    let live = true;
    db.set(Project)
      .findAsync(id)
      .then((p) => {
        if (!live) return;
        if (p) openProject(p);
        else navigate({ project: undefined });
      })
      .catch((e) => {
        if (!live) return;
        toast.error(errMsg(e), { title: "Could not open project" });
        navigate({ project: undefined });
      });
    return () => {
      live = false;
    };
  }, []);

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
  // Deleting asks first, and goes through its own scope: if the save fails, nothing is left
  // pending on the shared context for the next unrelated save to carry out.
  const removeProject = async (p: Project): Promise<void> => {
    const ok = await confirm({
      title: "Delete project?",
      message: `"${p.Title ?? "This project"}" goes to the site recycle bin.`,
      confirmText: "Delete",
      destructive: true,
    });
    if (!ok) return;
    try {
      await tasks.run(
        async () => {
          const scope = db.createScope();
          const row = await scope.set(Project).findAsync(idOf(p));
          if (!row) return; // already gone
          scope.set(Project).remove(row);
          await scope.saveChangesAsync();
        },
        { label: "Deleting project…", blocking: true },
      );
      toast.success("Project deleted");
      reload();
    } catch (e) {
      toast.error(errMsg(e), { title: "Delete failed" });
    }
  };
  const uploadArtifact = async (p: Project): Promise<void> => {
    // Pre-set nav + FK: the form's lookup displays it without a fetch, and relationship
    // fixup carries it at save (nav wins).
    const draft = Object.assign(new ProjectArtifact(), {
      Project: p,
      ProjectId: p.Id ?? null,
    });
    const { action } = await showDocumentForm({
      surface: "modal",
      title: `Add file — ${p.Title ?? ""}`,
      entity: draft,
      mode: "create",
    });
    if (action === "submit") toast.success("File uploaded");
  };

  if (views.loading) return null; // the store decides the layout; do not flash the default

  const today = new Date();
  return (
    <>
      <div style={toolbarRow}>
        <span data-feature="project.form">
          <ui.Button
            text="New project"
            appearance="primary"
            onClick={() => void createProject()}
          />
        </span>
        <span data-feature="portfolio.views">{views.picker}</span>
        <div style={{ width: 180 }}>
          <ui.Dropdown
            label="Group by"
            value={grouping}
            options={(Object.keys(GROUPINGS) as Grouping[]).map((key) => ({
              key,
              text: GROUPINGS[key].text,
              data: key,
            }))}
            onChange={(v) => setGroup({ g: v === "none" ? null : String(v) })}
          />
        </div>
      </div>
      <div data-feature="portfolio.table" style={{ marginTop: 12 }}>
        <SpeelEntityTable
          ref={tableRef}
          of={Project}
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
            // The title opens the project in place. It is a real link to this page with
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
            p.Status.with({ align: "center" }),
            p.Priority,
            p.Owner,
            p.Program,
            p.DueDate,
            p.Budget.with({ align: "end" }),
            {
              key: "health",
              header: "Health",
              align: "center",
              render: (r) => HEALTH_LABEL[projectHealth(r, today)],
              sortValue: (r) => (r.DueDate ? r.DueDate.getTime() : 0),
            },
            p.Description.with({ wrap: true }),
          ]}
          rowActions={{
            onView: openProject,
            onEdit: (p) => void editProject(p),
            onDelete: (p) => void removeProject(p),
            custom: [
              {
                key: "upload-file",
                iconName: "Upload",
                title: "Upload file",
                onClick: (p) => void uploadArtifact(p),
              },
            ],
          }}
          emptyMessage="No projects match — try another view, or create one."
          loadingMessage="Loading projects…"
        />
      </div>
    </>
  );
};
