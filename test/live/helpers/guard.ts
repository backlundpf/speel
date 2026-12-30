import { PREFIX } from "./prefix.ts";

const WEB_PERMISSIONS =
  /^(?:site\/rootweb|web)\/(?:breakroleinheritance|resetroleinheritance|roleassignments|roledefinitions)/i;
const LIST_BY_TITLE = /\/lists\/getbytitle\('((?:[^']|'')*)'\)/i;

function decoded(url: string): string {
  try {
    return decodeURIComponent(url);
  } catch {
    return url;
  }
}

function refusal(method: string, url: string): string | null {
  if (/^(?:GET|HEAD)$/i.test(method)) return null;
  const path = decoded(url).split(/\/_api\//i)[1] ?? "";
  if (WEB_PERMISSIONS.test(path)) {
    return `Refused to change permissions on the web itself: ${method} ${path}`;
  }
  const title = LIST_BY_TITLE.exec(`/${path}`)?.[1];
  if (title !== undefined && !title.startsWith(PREFIX)) {
    return `Refused to write to '${title}', which this suite did not create.`;
  }
  return null;
}

/**
 * Why a request must not be sent, or null. The test site is shared, so nothing here may change
 * the web's own permissions, its permission levels, or a list the suite did not create. A $batch
 * is judged by the requests inside it.
 */
export function forbiddenWrite(
  url: string,
  method = "GET",
  body?: string,
): string | null {
  if (/\/\$batch\b/i.test(decoded(url))) {
    const inner = (body ?? "").matchAll(/^([A-Z]+) (.+) HTTP\/1\.1\s*$/gm);
    for (const [, innerMethod, innerUrl] of inner) {
      const reason = refusal(innerMethod!, innerUrl!);
      if (reason !== null) return reason;
    }
    return null;
  }
  return refusal(method, url);
}
