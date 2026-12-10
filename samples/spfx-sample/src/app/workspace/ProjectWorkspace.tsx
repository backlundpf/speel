import * as React from "react";
// Speel gap "NavTabs": the adapter has no tab strip; Fluent's Pivot in both skins.
import { Pivot, PivotItem } from "@fluentui/react";
import { useOverlays, useSpeelContext, useSpeelUI } from "@speel/react";
import { Project } from "../../entities/Project";
import { WORKSPACE_TABS, type WorkspaceTab } from "../route";
import { useAppRoute } from "../useAppRoute";
import { PROJECT_SECTIONS } from "../projects/projectForm";
import { deleteProjectAsync } from "../projects/deleteProject";
import { errMsg } from "../shared/errors";
import { hrefWith, projectLink } from "../shared/href";
import { useConfirmDelete } from "../shared/useConfirmDelete";
import { StatusPill } from "../shared/StatusPill";
import { PersonaName } from "../shared/PersonaName";
import { shortDate } from "../shared/dates";
import { OverviewTab } from "./OverviewTab";
import { TasksTab } from "./tasks/TasksTab";
import { MilestonesTab } from "./MilestonesTab";
import { FilesTab } from "./FilesTab";
import { RisksTab } from "./RisksTab";
import { StatusTab } from "./StatusTab";
import { useProjectStatuses } from "../status/useProjectStatuses";
import { healthView, latestSubmitted } from "../status/reportedHealth";
import { ProjectHealthBadge } from "../status/ProjectHealthBadge";

const PANEL_ID = "pt-section-panel";

/** One of the header's facts: a muted label, then its value. */
const Fact: React.FC<{ label: string; children: React.ReactNode }> = ({
  label,
  children,
}) => (
  <li>
    <span className="pt-fact-label">{label}</span> {children}
  </li>
);

/** One project: its header, its sections, and the open section. */
export const ProjectWorkspace: React.FC<{ projectId: number }> = ({
  projectId,
}) => {
  const ui = useSpeelUI();
  const db = useSpeelContext();
  const { toast, showForm } = useOverlays();
  const confirmDelete = useConfirmDelete();
  const [route, navigate] = useAppRoute();
  const [moreOpen, setMoreOpen] = React.useState(false);
  const [project, setProject] = React.useState<Project | null>(null);
  // Bumped after a save: the entity is edited in place, so the header re-reads it.
  const [version, setVersion] = React.useState(0);
  // Loaded once for the workspace: the header's health, the Overview and the Status tab.
  const statuses = useProjectStatuses(projectId);

  // A link to a project that is gone (or cannot load) lands on the portfolio, and the bad
  // link is replaced rather than left one Back step away.
  React.useEffect(() => {
    let live = true;
    // A query, not findAsync: findAsync answers from the identity map first, and a project
    // deleted through a scope since this context loaded it is still there.
    db.set(Project)
      .where((p) => p.Id.eq(projectId))
      .include((p) => p.Owner)
      .include((p) => p.Reviewers)
      .include((p) => p.Program)
      .toArrayAsync()
      .then(([p]) => {
        if (!live) return;
        if (p) setProject(p);
        else
          navigate({ project: undefined, tab: undefined }, { replace: true });
      })
      .catch((e) => {
        if (!live) return;
        toast.error(errMsg(e), { title: "Could not open project" });
        navigate({ project: undefined, tab: undefined }, { replace: true });
      });
    return () => {
      live = false;
    };
  }, [db, projectId]);

  if (!project) return <ui.Spinner label="Loading project…" />;

  const tab: WorkspaceTab = route.tab ?? "overview";
  const today = new Date();
  const title = project.Title?.trim() || "(Untitled project)";
  const toPortfolio = (opts?: { replace?: boolean }): void =>
    navigate({ project: undefined, tab: undefined }, opts);

  // The portfolio's edit flow: the project form in a panel.
  const editProject = async (): Promise<void> => {
    const { action } = await showForm({
      surface: "panel",
      title: `Edit: ${project.Title ?? ""}`,
      entity: project,
      mode: "edit",
      sections: PROJECT_SECTIONS,
    });
    if (action === "submit") {
      toast.success("Project saved");
      setVersion((v) => v + 1);
    }
  };
  const removeProject = async (): Promise<void> => {
    const deleted = await confirmDelete({
      title: "Delete project?",
      message: `"${project.Title ?? "This project"}" and its tasks, milestones, risks, statuses and files go to the site recycle bin. If any of them cannot be deleted, the project stays.`,
      label: "Deleting project…",
      run: (scope) => deleteProjectAsync(scope, projectId),
      done: "Project deleted",
    });
    // The project is gone: its link is replaced, not left one Back step away.
    if (deleted) toPortfolio({ replace: true });
  };
  const copyLink = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(projectLink(projectId));
      toast.success("Link copied");
    } catch (e) {
      toast.error(errMsg(e), { title: "Could not copy the link" });
    }
  };

  return (
    <>
      <div data-feature="workspace.header" className="pt-ws-header">
        <nav aria-label="Breadcrumb" className="pt-breadcrumb">
          <ui.Link
            href={hrefWith({
              project: null,
              tab: null,
              tasks: null,
              risks: null,
            })}
            text="Projects"
            onClick={() => toPortfolio()}
          />
          <span aria-hidden className="pt-meta">
            ›
          </span>
        </nav>
        <div className="pt-title-row">
          <h2 className="pt-title">{title}</h2>
          <StatusPill status={project.Status} />
          {/* Nothing until the statuses load, so the schedule's health never flashes first. */}
          {statuses.rows && (
            <ProjectHealthBadge
              view={healthView(project, statuses.rows, today)}
              today={today}
            />
          )}
          <div className="pt-toolbar-end">
            <span data-feature="project.form">
              <ui.Button
                text="Edit project"
                iconName="Edit"
                appearance="secondary"
                onClick={() => void editProject()}
              />
            </span>
            <ui.Menu
              open={moreOpen}
              onOpenChange={setMoreOpen}
              sections={[
                {
                  key: "project",
                  items: [
                    {
                      key: "copy",
                      text: "Copy link",
                      iconName: "Link",
                      onClick: () => void copyLink(),
                    },
                    {
                      key: "delete",
                      text: "Delete project",
                      iconName: "Delete",
                      onClick: () => void removeProject(),
                    },
                  ],
                },
              ]}
              trigger={
                <ui.IconButton
                  iconName="More"
                  title="More"
                  ariaLabel="More project actions"
                  ariaHasPopup="menu"
                  ariaExpanded={moreOpen}
                  onClick={() => setMoreOpen(!moreOpen)}
                />
              }
            />
          </div>
        </div>
        <ul aria-label="Project facts" className="pt-facts">
          <li>
            <PersonaName person={project.Owner} empty="No owner yet" />
          </li>
          <Fact label="Due">
            {project.DueDate ? shortDate(project.DueDate, today) : "—"}
          </Fact>
          <Fact label="Priority">{project.Priority ?? "—"}</Fact>
          <Fact label="Program">{project.Program?.Title ?? "—"}</Fact>
        </ul>
      </div>
      <div data-feature="workspace.sections" className="pt-tabs">
        <Pivot
          aria-label="Project sections"
          headersOnly
          linkFormat="links"
          overflowBehavior="menu"
          overflowAriaLabel="More sections"
          selectedKey={tab}
          getTabId={(key) => `pt-section-${key}`}
          // Each section is a place in the URL; switching replaces it (no Back step).
          onLinkClick={(item) => {
            const key = item?.props.itemKey as WorkspaceTab | undefined;
            if (key && key !== tab) navigate({ tab: key });
          }}
        >
          {WORKSPACE_TABS.map((s) => (
            <PivotItem
              key={s.tab}
              itemKey={s.tab}
              headerText={s.label}
              headerButtonProps={{ "aria-controls": PANEL_ID }}
            />
          ))}
        </Pivot>
      </div>
      <div
        role="tabpanel"
        id={PANEL_ID}
        aria-labelledby={`pt-section-${tab}`}
        className="pt-tabpanel"
      >
        {tab === "overview" && (
          <OverviewTab
            project={project}
            version={version}
            latest={
              !statuses.rows
                ? undefined
                : statuses.failed && statuses.rows.length === 0
                  ? "failed"
                  : latestSubmitted(statuses.rows)
            }
          />
        )}
        {tab === "tasks" && <TasksTab project={project} />}
        {tab === "milestones" && <MilestonesTab project={project} />}
        {tab === "risks" && <RisksTab project={project} />}
        {tab === "files" && <FilesTab project={project} />}
        {tab === "status" && (
          <StatusTab
            project={project}
            statuses={statuses.rows}
            reload={statuses.reload}
            failed={statuses.failed}
          />
        )}
      </div>
    </>
  );
};
