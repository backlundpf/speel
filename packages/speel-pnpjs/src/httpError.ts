// src/httpError.ts

/**
 * SharePoint's own error, from a PnPjs HttpRequestError message. PnPjs 4.x
 * appends the raw response body after "::> "; SharePoint's body is an OData error,
 * `{ "odata.error" | "error": { code, message: { value } | string } }`. Each part is
 * undefined when the message carries no such body.
 */
function serverErrorIn(wrapperMessage: string): {
  code?: string;
  message?: string;
} {
  const at = wrapperMessage.indexOf("::> ");
  if (at < 0) return {};
  let body: unknown;
  try {
    body = JSON.parse(wrapperMessage.slice(at + 4));
  } catch {
    return {};
  }
  const o = body as Record<
    string,
    { code?: unknown; message?: unknown } | undefined
  >;
  const err = o["odata.error"] ?? o["error"];
  const code = typeof err?.code === "string" && err.code ? err.code : undefined;
  const m = err?.message;
  const v = typeof m === "string" ? m : (m as { value?: unknown })?.value;
  const message = typeof v === "string" && v ? v : undefined;
  return {
    ...(code !== undefined ? { code } : {}),
    ...(message !== undefined ? { message } : {}),
  };
}

/**
 * SharePoint's `odata.error.code` for AddSubFolderUsingPath on a name that is
 * already taken. Captured live 2026-11-12: HTTP 500, the same code whatever the
 * language (the message is localized — "…already exists." / "…ist bereits
 * vorhanden."), and the same code when a FILE holds the name.
 */
export const FOLDER_NAME_TAKEN_CODE = "-2130245363";
const NAME_TAKEN_CODES = new Set([
  FOLDER_NAME_TAKEN_CODE,
  "-2130575257", // file add/move/copy name taken
  "-2130575293", // site group title taken
]);

function fallbackMessage(
  status: number | undefined,
  serverCode: string | undefined,
): string {
  const code = serverCode?.split(",")[0]?.trim();
  if (code !== undefined && NAME_TAKEN_CODES.has(code)) {
    return "That name is already taken.";
  }
  switch (status) {
    case 401:
    case 403:
      return "Access denied.";
    case 404:
      return "Not found.";
    case 409:
      return "Save conflict. Refresh before saving again.";
    case 423:
      return "The file is locked or checked out.";
    case 429:
    case 503:
      return "SharePoint is busy. Try again.";
    default:
      return `SharePoint request failed (HTTP ${status ?? "unknown"}).`;
  }
}

/**
 * Make a thrown PnPjs error safe to show: SharePoint's own message when the response
 * carries one, otherwise a short status sentence. PnPjs's wrapper (with the raw response
 * body) and all other details stay available as `cause`; non-wrapper errors, including
 * transport failures, pass through unchanged.
 */
export function safeHttpError(err: unknown): unknown {
  if (typeof err !== "object" || err === null) return err;
  const raw =
    typeof (err as { message?: unknown }).message === "string"
      ? (err as { message: string }).message
      : "";
  if (
    !raw.includes("Error making HttpClient request in queryable") &&
    !raw.includes("::> ")
  ) {
    return err;
  }
  const facts = httpErrorFacts(err);
  if (facts.status === undefined || facts.status <= 0) return err;
  const server = serverErrorIn(raw);
  const safe = new Error(
    server.message ?? fallbackMessage(facts.status, facts.serverCode),
  ) as Error & { cause?: unknown; status?: number; serverCode?: string };
  if ("response" in err)
    Object.defineProperty(safe, "response", { value: err.response });
  if ("isHttpRequestError" in err)
    Object.defineProperty(safe, "isHttpRequestError", {
      value: err.isHttpRequestError,
    });
  safe.cause = err;
  safe.status = facts.status;
  if (facts.serverCode !== undefined) safe.serverCode = facts.serverCode;
  if (err instanceof Error) safe.name = err.name;
  return safe;
}

/**
 * The wire facts of a rejected PnPjs request: its HTTP status when there was a
 * response, the most specific body available, a human-readable message (the
 * server's own text when the body carries one), and the server's error code.
 *
 * `serverCode` is SharePoint's `odata.error.code` — e.g.
 * `"-2130245363, Microsoft.SharePoint.SPException"` — which, unlike the message,
 * is not localized. Match on it, not on the text.
 *
 * PnPjs rejects loosely (an HttpRequestError, a plain object, sometimes a bare
 * value), so every field is read defensively.
 */
export function httpErrorFacts(err: unknown): {
  status?: number;
  message: string;
  body: unknown;
  serverCode?: string;
} {
  if (typeof err !== "object" || err === null) {
    return { message: String(err), body: err };
  }
  const e = err as { status?: unknown; message?: unknown; data?: unknown };
  const raw =
    typeof e.message === "string" && e.message ? e.message : String(err);
  const server = serverErrorIn(raw);
  const body =
    e.data !== undefined
      ? e.data
      : typeof e.message === "string" && e.message
        ? e.message
        : err;
  return {
    ...(typeof e.status === "number" ? { status: e.status } : {}),
    message: server.message ?? raw,
    body,
    ...(server.code !== undefined ? { serverCode: server.code } : {}),
  };
}
