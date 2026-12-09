import * as React from "react";
import { useOverlays, useSpeelContext, useSpeelUI } from "@speel/react";
import { Project } from "../../entities/Project";
import { WORKSPACE_TABS, type WorkspaceTab } from "../route";
import { useAppRoute } from "../useAppRoute";
import { HEALTH_LABEL, projectHealth } from "../projects/health";
import { errMsg } from "../shared/errors";
import { hrefWith } from "../shared/href";
import { OverviewTab } from "./OverviewTab";
import { TasksTab } from "./tasks/TasksTab";
import { MilestonesTab } from "./MilestonesTab";
import { FilesTab } from "./FilesTab";

const sectionList: React.CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  gap: 4,
  listStyle: "none",
  margin: "12px 0 16px",
  padding: 0,
};
const meta: React.CSSProperties = {
  display: "flex",
  flexWrap: "wrap",
  gap: 16,
  opacity: 0.8,
};

/** One project: its header, its sections, and the open section. */
export const ProjectWorkspace: React.FC<{ projectId: number }> = ({
  projectId,
}) => {
  const ui = useSpeelUI();
  const db = useSpeelContext();
  const { toast } = useOverlays();
  const [route, navigate] = useAppRoute();
  const [project, setProject] = React.useState<Project | null>(null);
  // Bumped after a save: the entity is edited in place, so the header re-reads it.
  const [, setVersion] = React.useState(0);

  // A link to a project that is gone (or cannot load) lands on the portfolio, and the bad
  // link is replaced rather than left one Back step away.
  React.useEffect(() => {
    let live = true;
    // A query, not findAsync: findAsync answers from the identity map first, and a project
    // deleted through a scope since this context loaded it is still there.
    db.set(Project)
      .where((p) => p.Id.eq(projectId))
      .include((p) => p.Owner)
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
  return (
    <>
      <ui.Link
        href={hrefWith({ project: null, tab: null })}
        text="All projects"
        onClick={() => navigate({ project: undefined, tab: undefined })}
      />
      <h2 style={{ margin: "8px 0 4px" }}>
        {project.Title?.trim() || "(Untitled project)"}
      </h2>
      <div style={meta}>
        {project.Status && <span>{project.Status}</span>}
        <span>{HEALTH_LABEL[projectHealth(project, today)]}</span>
        {project.Owner?.Title && <span>Owner: {project.Owner.Title}</span>}
      </div>
      {/* Each section is a place in the URL, so this is navigation (aria-current), not ARIA
          tabs — the same semantics as the main navigation. */}
      <nav aria-label="Project sections" data-feature="workspace.sections">
        <ul style={sectionList}>
          {WORKSPACE_TABS.map((s) => (
            <li key={s.tab}>
              <ui.Button
                text={s.label}
                appearance={s.tab === tab ? "primary" : "subtle"}
                {...(s.tab === tab ? { ariaCurrent: "page" as const } : {})}
                onClick={() => navigate({ tab: s.tab })}
              />
            </li>
          ))}
        </ul>
      </nav>
      {tab === "overview" && (
        <OverviewTab
          project={project}
          onSaved={() => setVersion((v) => v + 1)}
        />
      )}
      {tab === "tasks" && <TasksTab project={project} />}
      {tab === "milestones" && <MilestonesTab project={project} />}
      {tab === "files" && <FilesTab project={project} />}
    </>
  );
};
