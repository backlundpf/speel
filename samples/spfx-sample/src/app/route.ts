/** The app's screens, as named in the URL's `view` parameter. */
export type View = "projects";

export const VIEWS: readonly View[] = ["projects"];

/** Where the app is: one screen, optionally one project, optionally one tab. */
export interface AppRoute {
  view: View;
  project: number | undefined;
  tab: string | undefined;
}

/** The URL parameters as `useUrlState` decodes them. */
export interface RawRoute {
  view: string | null;
  project: number | null;
  tab: string | null;
}

const isView = (v: string | null): v is View =>
  v !== null && (VIEWS as readonly string[]).includes(v);

/**
 * The route a URL names. A stale or mistyped view opens the default screen rather than
 * nothing, and a project id that cannot be a list item id is dropped.
 */
export function parseRoute(raw: RawRoute): AppRoute {
  const project =
    raw.project !== null && Number.isInteger(raw.project) && raw.project > 0
      ? raw.project
      : undefined;
  return {
    view: isView(raw.view) ? raw.view : "projects",
    project,
    tab: raw.tab ?? undefined,
  };
}
