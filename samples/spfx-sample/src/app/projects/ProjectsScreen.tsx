import * as React from "react";
import { folderFor } from "../access/accessModel";
import {
  useOverlays,
  useSpeelUI,
  type ColumnDescriptor,
  type SpeelEntityTableHandle,
} from "@speel/react";
import { Project } from "../../entities/Project";
import type { ProjectStatus } from "../../entities/ProjectStatus";
import { useAppRoute } from "../useAppRoute";
import { StatusPill } from "../shared/StatusPill";
import { PROJECT_SECTIONS } from "./projectForm";
import { ProjectWorkspace } from "../workspace/ProjectWorkspace";
import { useConfirmDelete } from "../shared/useConfirmDelete";
import { deleteProjectAsync } from "./deleteProject";
import { isOpenProject } from "./openProjects";
import { usePortfolioStatuses } from "../status/usePortfolioStatuses";
import { useOpenMonths } from "../status/finalisedMonths";
import { monthShort } from "../status/months";
import { monthState } from "../status/statusRules";
import { ProjectsTable } from "../shared/ProjectsTable";

/** How far along a month's status is, for sorting: who owes one first. */
const MONTH_STATE_RANK: Record<string, number> = {
  None: 0,
  Draft: 1,
  Submitted: 2,
  Locked: 3,
  "—": 4,
};

/** The portfolio: every project, in saved views, each opening its workspace. */
const Portfolio: React.FC = () => {
  const ui = useSpeelUI();
  const { toast, showForm } = useOverlays();
  const confirmDelete = useConfirmDelete();
  const [, navigate] = useAppRoute();
  const tableRef = React.useRef<SpeelEntityTableHandle>(null);
  const reload = (): void => void tableRef.current?.reload();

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

  const statusesOf = (p: Project): ProjectStatus[] =>
    statuses?.get(idOf(p)) ?? [];
  // None, Draft, Submitted or Locked for an open project; "—" for one that owes nothing, or
  // when the statuses could not load (not known is not None).
  const owed = (p: Project): string =>
    month && !statusesFailed && isOpenProject(p.Status)
      ? monthState(statusesOf(p), month)
      : "—";
  // Who still owes this month's status: the team's own column (it reads the months' reports).
  const monthStatus: ColumnDescriptor<Project> = {
    key: "monthStatus",
    shrink: 1,
    header: month ? `${monthShort(month, today)} status` : "Month status",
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
  };
  return (
    <ProjectsTable
      tableRef={tableRef}
      viewsId="pj"
      statusesByProject={statuses}
      extraColumns={[monthStatus]}
      toolbar={
        <span data-feature="project.form">
          <ui.Button
            text="New project"
            iconName="Add"
            appearance="primary"
            onClick={() => void createProject()}
          />
        </span>
      }
      rowActions={{
        onEdit: (p) => void editProject(p),
        onDelete: (p) => void removeProject(p),
      }}
      onOpen={openProject}
      emptyMessage="No projects match — try another view, or create one."
    />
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
