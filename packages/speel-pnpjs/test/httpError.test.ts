// test/httpError.test.ts
import { describe, it, expect } from "vitest";
import { httpErrorFacts, safeHttpError } from "../src/httpError.js";

// PnPjs 4.x HttpRequestError puts the raw response text after "::> " in its message.
const wrapped = (status: number, body: string) => ({
  status,
  message: `Error making HttpClient request in queryable [${status}] Internal Server Error ::> ${body}`,
});

describe("httpErrorFacts", () => {
  it("takes the server's message out of an odata.error body (odata=verbose/minimal)", () => {
    const f = httpErrorFacts(
      wrapped(
        500,
        JSON.stringify({
          "odata.error": {
            code: "-2130245363, Microsoft.SharePoint.SPException",
            message: { lang: "en-US", value: "The folder already exists." },
          },
        }),
      ),
    );
    expect(f).toMatchObject({
      status: 500,
      message: "The folder already exists.",
    });
  });

  it("takes the server's message out of an error body with a message object", () => {
    const f = httpErrorFacts(
      wrapped(
        403,
        JSON.stringify({
          error: {
            code: "-2147024891, System.UnauthorizedAccessException",
            message: { lang: "en-US", value: "Access denied." },
          },
        }),
      ),
    );
    expect(f.message).toBe("Access denied.");
  });

  it("takes the server's message out of an error body with a string message", () => {
    const f = httpErrorFacts(
      wrapped(
        429,
        JSON.stringify({ error: { code: "x", message: "Slow down." } }),
      ),
    );
    expect(f.message).toBe("Slow down.");
  });

  it("exposes the server's language-neutral error code", () => {
    const odata = httpErrorFacts(
      wrapped(
        500,
        JSON.stringify({
          "odata.error": {
            code: "-2130245363, Microsoft.SharePoint.SPException",
            message: { lang: "de-DE", value: "ist bereits vorhanden." },
          },
        }),
      ),
    );
    expect(odata.serverCode).toBe(
      "-2130245363, Microsoft.SharePoint.SPException",
    );
    const plain = httpErrorFacts(
      wrapped(429, JSON.stringify({ error: { code: "x", message: "m" } })),
    );
    expect(plain.serverCode).toBe("x");
    expect(
      httpErrorFacts(new Error("network down")).serverCode,
    ).toBeUndefined();
  });

  it("keeps the wrapper message when the body is not a recognizable error", () => {
    const e = wrapped(502, "<html>Bad gateway</html>");
    expect(httpErrorFacts(e).message).toBe(e.message);
  });

  it("keeps a plain error's message", () => {
    expect(httpErrorFacts(new Error("network down"))).toEqual({
      message: "network down",
      body: "network down",
    });
  });
});

describe("safeHttpError", () => {
  it.each([
    [409, "Save conflict"],
    [423, "locked or checked out"],
  ] as const)(
    "handles status %i and preserves the response",
    (status, text) => {
      const response = { status };
      const original = Object.assign(wrapped(status, "<html>error</html>"), {
        response,
        isHttpRequestError: true,
      });
      const error = safeHttpError(original);
      expect(error).toMatchObject({
        response,
        isHttpRequestError: true,
        cause: original,
      });
      expect((error as Error).message).toContain(text);
    },
  );
  it("uses SharePoint's message and keeps the PnPjs error as cause", () => {
    const original = wrapped(
      500,
      JSON.stringify({
        "odata.error": {
          code: "-2130245363, Microsoft.SharePoint.SPException",
          message: { value: "The folder already exists." },
        },
      }),
    );
    const safe = safeHttpError(original) as Error & {
      cause?: unknown;
      status?: number;
      serverCode?: string;
    };
    expect(safe.message).toBe("The folder already exists.");
    expect(safe.cause).toBe(original);
    expect(safe.status).toBe(500);
    expect(safe.serverCode).toContain("-2130245363");
  });

  it("explains raw response bodies by status and known name-taken code", () => {
    const html = wrapped(503, "<html>Service Unavailable</html>");
    expect((safeHttpError(html) as Error).message).toBe(
      "SharePoint is busy. Try again.",
    );
    const denied = wrapped(403, "<html>Forbidden</html>");
    expect((safeHttpError(denied) as Error).message).toBe("Access denied.");
    const missing = wrapped(404, "<html>Not Found</html>");
    expect((safeHttpError(missing) as Error).message).toBe("Not found.");
    const taken = wrapped(
      400,
      JSON.stringify({
        error: { code: "-2130575257, Microsoft.SharePoint.SPException" },
      }),
    );
    expect((safeHttpError(taken) as Error).message).toBe(
      "That name is already taken.",
    );
  });

  it("leaves transport failures and non-wrapper errors unchanged", () => {
    const network = new Error("network down");
    expect(safeHttpError(network)).toBe(network);
    const plain = { status: 400, message: "The file is not checked out." };
    expect(safeHttpError(plain)).toBe(plain);
  });
});
