import type { WorkspaceTab } from "../route";

/**
 * This page's URL with some parameters set (a string) or removed (null): the `href` of an
 * in-app link, so the link's own menu, a middle click or a copy carries the place.
 */
export function hrefWith(params: Record<string, string | null>): string {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(params)) {
    if (value === null) url.searchParams.delete(key);
    else url.searchParams.set(key, value);
  }
  return url.toString();
}

/**
 * The link to a project — or to one of its sections: this page with `project` (and `tab`) as
 * its only parameters. Whatever else the URL carries (another screen's state, a viewer's
 * showcase or skin) is the viewer's, not the project's.
 */
export function projectLink(projectId: number, tab?: WorkspaceTab): string {
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  url.searchParams.set("project", String(projectId));
  if (tab && tab !== "overview") url.searchParams.set("tab", tab);
  return url.toString();
}
