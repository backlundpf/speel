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
