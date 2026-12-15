// Plain data, no speel imports: where the portal is, read from the URL.

/** A project's sections in the portal, as named in the URL's `tab` parameter. */
export type PortalTab =
  "overview" | "milestones" | "tasks" | "files" | "status";

/** The portal's sections in navigation order. */
export const PORTAL_TABS: readonly { tab: PortalTab; label: string }[] = [
  { tab: "overview", label: "Overview" },
  { tab: "milestones", label: "Milestones" },
  { tab: "tasks", label: "Tasks" },
  { tab: "files", label: "Files" },
  { tab: "status", label: "Status" },
];

/** Where the portal is: the projects list, or one project and one of its sections. */
export interface PortalRoute {
  project: number | undefined;
  tab: PortalTab | undefined;
}

/** The URL parameters as `useUrlState` decodes them (the team app's names). */
export interface RawPortalRoute {
  view: string | null;
  project: number | null;
  tab: string | null;
}

const LIST: PortalRoute = { project: undefined, tab: undefined };

const isTab = (t: string): t is PortalTab =>
  PORTAL_TABS.some((p) => p.tab === t);

/**
 * The place a URL names. The portal has one screen: a link to any other (`view=reports`), to
 * a section it does not have (`tab=risks`, a mistyped one) or to an id that cannot be a list
 * item's opens the projects list instead.
 */
export function parsePortalRoute(raw: RawPortalRoute): PortalRoute {
  if (raw.view !== null && raw.view !== "projects") return LIST;
  if (raw.tab !== null && !isTab(raw.tab)) return LIST;
  const p = raw.project;
  if (p === null || !Number.isInteger(p) || p <= 0) return LIST;
  return {
    project: p,
    tab: raw.tab !== null && isTab(raw.tab) ? raw.tab : "overview",
  };
}

/** Whether the URL names something the portal does not open (and so should be corrected). */
export const misplaced = (raw: RawPortalRoute, route: PortalRoute): boolean =>
  (raw.view !== null && raw.view !== "projects") ||
  (raw.tab !== null && route.tab === undefined) ||
  (raw.project !== null && route.project === undefined);
