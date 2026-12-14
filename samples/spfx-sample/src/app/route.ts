/** The app's screens, as named in the URL's `view` parameter. */
export type View = "projects" | "risks" | "reports";

export const VIEWS: readonly View[] = ["projects", "risks", "reports"];

/** A project workspace's sections, as named in the URL's `tab` parameter. */
export type WorkspaceTab =
  "overview" | "tasks" | "milestones" | "risks" | "files" | "status";

/** The workspace's sections in navigation order. */
export const WORKSPACE_TABS: readonly { tab: WorkspaceTab; label: string }[] = [
  { tab: "overview", label: "Overview" },
  { tab: "tasks", label: "Tasks" },
  { tab: "milestones", label: "Milestones" },
  { tab: "risks", label: "Risks" },
  { tab: "files", label: "Files" },
  { tab: "status", label: "Status" },
];

/** Where the app is: one screen, optionally one project (on the Projects screen only), and —
 *  exactly when a project is open — one of its sections. */
export interface AppRoute {
  view: View;
  project: number | undefined;
  tab: WorkspaceTab | undefined;
}

/** The URL parameters as `useUrlState` decodes them. */
export interface RawRoute {
  view: string | null;
  project: number | null;
  tab: string | null;
}

const isView = (v: string | null): v is View =>
  v !== null && (VIEWS as readonly string[]).includes(v);

const isTab = (t: string | null): t is WorkspaceTab =>
  t !== null && WORKSPACE_TABS.some((w) => w.tab === t);

/**
 * The route a URL names. A stale or mistyped view opens the default screen rather than
 * nothing, a project id that cannot be a list item id (or on another screen) is dropped, and
 * an open project's unknown section opens its Overview.
 */
export function parseRoute(raw: RawRoute): AppRoute {
  const view: View = isView(raw.view) ? raw.view : "projects";
  const project =
    view === "projects" &&
    raw.project !== null &&
    Number.isInteger(raw.project) &&
    raw.project > 0
      ? raw.project
      : undefined;
  return {
    view,
    project,
    tab:
      project === undefined ? undefined : isTab(raw.tab) ? raw.tab : "overview",
  };
}
