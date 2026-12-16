// test/SharePointProvider.batchUnknown.test.ts
import { describe, it, expect } from "vitest";
import {
  BatchOutcomeUnknownError,
  DbBatchOutcomeUnknownException,
} from "@speel/core";
import { textProperty } from "@speel/core/testing";
import {
  SharePointProvider,
  isUnreadableBatchReply,
} from "../src/SharePointProvider.js";

const TITLE = textProperty("Title");

const PREAMBLE =
  "Could not properly parse responses to match requests in batch, " +
  "with error ::> Unexpected end of input";

/** A provider whose $batch POST is answered but whose multipart reply cannot be read. */
function unreadableSp(rejection: unknown = new Error(PREAMBLE)) {
  const opsQueued: string[] = [];
  const list = {
    items: {
      add: (payload: Record<string, unknown>) => {
        opsQueued.push(`add:${String(payload.Title)}`);
        return new Promise(() => undefined); // PnPjs never settles these after a bad reply
      },
      getById: (id: number) => ({
        update: () => {
          opsQueued.push(`update:${id}`);
          return new Promise(() => undefined);
        },
        delete: () => {
          opsQueued.push(`delete:${id}`);
          return new Promise(() => undefined);
        },
        recycle: () => {
          opsQueued.push(`recycle:${id}`);
          return new Promise(() => undefined);
        },
      }),
    },
  };
  const sp: any = {
    web: { lists: { getByTitle: () => list, getById: () => list } },
    batched: () => [sp, async () => Promise.reject(rejection)],
  };
  return { sp, opsQueued };
}

describe("isUnreadableBatchReply", () => {
  it.each([
    "Could not properly parse responses to match requests in batch, with error ::> boom",
    "Invalid response, line 12",
    "Invalid status, line 12",
    "Unexpected end of input",
  ])("recognises PnPjs's parse rejection %j", (message) => {
    expect(isUnreadableBatchReply(new Error(message))).toBe(true);
  });

  it("leaves an HTTP failure of the POST, a bare value and a different error alone", () => {
    expect(
      isUnreadableBatchReply(
        Object.assign(new Error("Invalid response, line 1"), { status: 500 }),
      ),
    ).toBe(false);
    expect(isUnreadableBatchReply(new Error("Invalid response, line 1"))).toBe(
      true,
    );
    expect(
      isUnreadableBatchReply(new Error("HTTP 500 from /_api/$batch")),
    ).toBe(false);
    expect(isUnreadableBatchReply("Unexpected end of input")).toBe(false);
    expect(isUnreadableBatchReply(undefined)).toBe(false);
  });
});

describe("SharePointProvider.executeBatchAsync with an unreadable reply", () => {
  it("reports an unknown outcome instead of a failure", async () => {
    const { sp, opsQueued } = unreadableSp();
    const provider = new SharePointProvider(sp);
    const error = await provider
      .executeBatchAsync([
        {
          kind: "insert",
          list: { kind: "title", value: "Blogs" },
          fields: [{ property: TITLE, value: "A" }],
          folderServerRelativeUrl: null,
          clientToken: "t1",
        },
        {
          kind: "update",
          list: { kind: "title", value: "Blogs" },
          id: 7,
          fields: [{ property: TITLE, value: "B" }],
          etag: "*",
          clientToken: "t2",
        },
      ])
      .catch((err: unknown) => err);
    expect(error).toBeInstanceOf(BatchOutcomeUnknownError);
    expect((error as Error).message).toContain(
      "Could not properly parse responses",
    );
    expect((error as Error).message).toContain("may have applied 2 operations");
    // Both requests were enrolled in the batch before it was sent.
    expect(opsQueued).toEqual(["add:A", "update:7"]);
  });

  it("counts a single operation in the singular", async () => {
    const { sp } = unreadableSp(new Error("Invalid status, line 4"));
    const provider = new SharePointProvider(sp);
    const error = await provider
      .executeBatchAsync([
        {
          kind: "delete",
          list: { kind: "title", value: "Blogs" },
          id: 3,
          etag: "*",
          permanent: true,
          clientToken: "t1",
        },
      ])
      .catch((err: unknown) => err);
    expect((error as Error).message).toContain("may have applied 1 operation");
  });

  it("keeps an HTTP failure of the POST as that failure", async () => {
    const { sp } = unreadableSp(
      Object.assign(new Error("Invalid response, line 1"), { status: 503 }),
    );
    const provider = new SharePointProvider(sp);
    const error = await provider
      .executeBatchAsync([
        {
          kind: "delete",
          list: { kind: "title", value: "Blogs" },
          id: 3,
          etag: "*",
          permanent: true,
          clientToken: "t1",
        },
      ])
      .catch((err: unknown) => err);
    expect(error).not.toBeInstanceOf(BatchOutcomeUnknownError);
    expect((error as { status?: number }).status).toBe(503);
    expect(DbBatchOutcomeUnknownException).toBeTypeOf("function");
  });
});
