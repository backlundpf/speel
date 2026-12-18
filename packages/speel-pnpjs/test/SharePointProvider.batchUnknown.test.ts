import { describe, it, expect } from "vitest";
import { spfi, DefaultInit, DefaultHeaders } from "@pnp/sp";
import { DefaultParse, type Queryable } from "@pnp/queryable";
import { BatchOutcomeUnknownError } from "@speel/core";
import { SharePointProvider } from "../src/SharePointProvider.js";

function sendBatch(body: string, status = 200) {
  const transport = (instance: Queryable) => {
    instance.on.send.replace(async () => new Response(body, { status }));
    return instance;
  };
  const sp = spfi("https://contoso.sharepoint.com/sites/p").using(
    DefaultInit(),
    DefaultHeaders(),
    DefaultParse(),
    transport,
  );
  return new SharePointProvider(sp).executeBatchAsync([
    {
      kind: "delete",
      list: { kind: "title", value: "Blogs" },
      id: 3,
      etag: "*",
      permanent: true,
      clientToken: "t1",
    },
  ]);
}

describe("batch reply classification", () => {
  it.each([
    ["truncated body", "--batchresponse_a\n\nHTTP/1.1 200 OK\n\npartial"],
    ["malformed status", "--batchresponse_a\n\nbad status\n\n"],
    ["missing response", "--batchresponse_a--\n"],
  ])("marks %s as unknown", async (_, body) => {
    await expect(sendBatch(body)).rejects.toBeInstanceOf(
      BatchOutcomeUnknownError,
    );
  });

  it("keeps an HTTP failure of the POST as that failure", async () => {
    await expect(sendBatch("unavailable", 503)).rejects.toMatchObject({
      status: 503,
    });
  });
});
