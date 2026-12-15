import * as React from "react";
// Speel gap "NavTabs": the adapter has no tab strip; Fluent's Pivot.
import { Pivot, PivotItem } from "@fluentui/react";
import { useOverlays, useSpeelContext, useSpeelUI } from "@speel/react";
import { Project } from "../entities/Project";
import { ProjectStatus } from "../entities/ProjectStatus";
import { errMsg } from "../app/shared/errors";
import {
  WorkspaceHeader,
  useCopyProjectLink,
} from "../app/shared/WorkspaceHeader";
import { healthView } from "../app/status/reportedHealth";
import { PORTAL_TABS, type PortalTab } from "./route";
import { usePortalRoute } from "./usePortalRoute";
import { reportedOnly } from "./queries";
import { PortalOverview } from "./tabs/PortalOverview";
import { PortalMilestones } from "./tabs/PortalMilestones";
import { PortalTasks } from "./tabs/PortalTasks";
import { PortalFiles } from "./tabs/PortalFiles";
import { PortalStatus } from "./tabs/PortalStatus";

const PANEL_ID = "pt-section-panel";

/** A project's reported statuses, newest first; null until loaded, "failed" when not. */
export type PortalStatuses = ProjectStatus[] | null | "failed";

/** One customer project, read-only: its header, its sections, and the open section. */
export const PortalWorkspace: React.FC<{ projectId: number }> = ({
  projectId,
}) => {
  const ui = useSpeelUI();
  const db = useSpeelContext();
  const { toast } = useOverlays();
  const [route, navigate] = usePortalRoute();
  const [project, setProject] = React.useState<Project | null>(null);
  const [statuses, setStatuses] = React.useState<PortalStatuses>(null);
  const copyLink = useCopyProjectLink(projectId);
  const toList = (opts?: { replace?: boolean }): void =>
    navigate({ project: undefined, tab: undefined }, opts);

  // A link to a project that is gone, internal, or not this customer's lands on the list,
  // and the bad link is replaced rather than left one Back step away.
  React.useEffect(() => {
    let live = true;
    db.set(Project)
      .where((p) => p.Id.eq(projectId))
      .where((p) => p.CustomerId.isNotNull())
      .include((p) => p.Owner)
      .include((p) => p.Reviewers)
      .include((p) => p.Program)
      .toArrayAsync()
      .then(([p]) => {
        if (!live) return;
        if (p && p.CustomerId !== null && p.CustomerId !== undefined)
          setProject(p);
        else toList({ replace: true });
      })
      .catch((e) => {
        if (!live) return;
        toast.error(errMsg(e), { title: "Could not open project" });
        toList({ replace: true });
      });
    return () => {
      live = false;
    };
  }, [db, projectId]);

  const loadStatuses = React.useCallback(async (): Promise<void> => {
    try {
      const rows = await reportedOnly(
        db.set(ProjectStatus).where((s) => s.ProjectId.eq(projectId)),
      )
        .orderBy((s) => s.Month, "desc")
        .toArrayAsync();
      setStatuses(rows);
    } catch (e) {
      toast.error(errMsg(e), { title: "Could not load statuses" });
      setStatuses("failed");
    }
  }, [db, projectId]);
  React.useEffect(() => {
    void loadStatuses();
  }, [loadStatuses]);

  if (!project) return <ui.Spinner label="Loading project…" />;

  const tab: PortalTab = route.tab ?? "overview";
  const rows = Array.isArray(statuses) ? statuses : null;
  const health =
    statuses === null ? null : healthView(project, rows ?? [], new Date());

  return (
    <>
      <WorkspaceHeader
        project={project}
        health={health}
        onBack={() => toList()}
        actions={
          <ui.Button
            text="Copy link"
            iconName="Link"
            appearance="secondary"
            onClick={() => void copyLink()}
          />
        }
      />
      <div className="pt-tabs">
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
            const key = item?.props.itemKey as PortalTab | undefined;
            if (key && key !== tab) navigate({ tab: key });
          }}
        >
          {PORTAL_TABS.map((s) => (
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
          <PortalOverview
            project={project}
            statuses={statuses}
            onOpen={(t) => navigate({ tab: t })}
          />
        )}
        {tab === "milestones" && <PortalMilestones project={project} />}
        {tab === "tasks" && <PortalTasks project={project} />}
        {tab === "files" && <PortalFiles project={project} />}
        {tab === "status" && (
          <PortalStatus
            statuses={statuses}
            onRetry={() => {
              setStatuses(null);
              void loadStatuses();
            }}
          />
        )}
      </div>
    </>
  );
};
