import { expect, it } from "vitest";
import { withoutCallLog } from "./callLog.ts";

it("keeps what failed and drops the log, which holds the session's cookies", async () => {
  const fails = () =>
    Promise.reject(
      new Error(
        "apiRequestContext.fetch: Timeout 30000ms exceeded.\nCall log:\n  cookie: FedAuth=abc",
      ),
    );
  const error: Error = await withoutCallLog("GET web", fails).then(
    () => expect.unreachable(),
    (e: Error) => e,
  );
  expect(error.message).toBe(
    "GET web: apiRequestContext.fetch: Timeout 30000ms exceeded.",
  );
  expect(`${error.stack} ${String(error.cause)}`).not.toContain("FedAuth");
});
