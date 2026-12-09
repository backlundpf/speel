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
 * The link to a project: this page with `project` as its only parameter. Whatever else the
 * URL carries (the open section, a viewer's showcase or skin) is the viewer's, not the
 * project's.
 */
export function projectLink(projectId: number): string {
  const url = new URL(window.location.href);
  url.search = "";
  url.hash = "";
  url.searchParams.set("project", String(projectId));
  return url.toString();
}
