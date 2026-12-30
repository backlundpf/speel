import { describe, it, expect, vi } from "vitest";
import { SaveAbortedException } from "@speel/core";
import { IdentitySaveException } from "../src/errors.js";
import { build, seedGroup, seedUser, type Harness } from "./harness.js";
import { rowIn } from "./platform.js";

const CONTRIBUTE = 1073741827;

function ready(): Harness {
  const h = build();
  seedUser(h, { Id: 7, Title: "Ada", LoginName: "ada" });
  seedGroup(h, { Id: 3, Title: "Auditors" });
  seedGroup(h, { Id: 4, Title: "Owners" });
  h.ids.seedRoleDefinition({
    Id: CONTRIBUTE,
    Name: "Contribute",
    Kind: "contributor",
  });
  return h;
}

/** Aborts while the fake is sending its `chunk`-th request (0-based), which still completes. */
function abortDuringChunk(h: Harness, chunk: number): AbortSignal {
  const controller = new AbortController();
  const { batches } = h.ids;
  const push = batches.push.bind(batches);
  batches.push = (...sizes) => {
    if (batches.length === chunk) controller.abort();
    return push(...sizes);
  };
  return controller.signal;
}

function stageThree(h: Harness): void {
  h.identity.groups.addMember("Auditors", "ada");
  h.identity.groups.addMember("Owners", "ada");
  h.identity.groups.removeMember("Auditors", "ada");
}

const failureOf = async (
  save: Promise<unknown>,
): Promise<IdentitySaveException> => {
  const error: unknown = await save.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(IdentitySaveException);
  return error as IdentitySaveException;
};

describe("saveChangesAsync batching", () => {
  it("hands every operation to the provider in one call, with the signal", async () => {
    const h = ready();
    const execute = vi.spyOn(h.ids, "executeBatchAsync");
    const { signal } = new AbortController();
    h.identity.groups.addMember("Auditors", "ada");
    h.identity.groups.addMember("Owners", "ada");
    h.identity.permissions.for(rowIn("Contracts", 1)).grant(7, CONTRIBUTE);
    await h.identity.saveChangesAsync({ signal });
    expect(execute).toHaveBeenCalledTimes(1);
    expect(execute.mock.calls[0]![0]).toHaveLength(3);
    expect(execute.mock.calls[0]![1]).toEqual({ signal });
  });

  it("keeps the order across the provider's chunks", async () => {
    const h = ready();
    h.ids.chunkSize = 2;
    stageThree(h);
    expect(await h.identity.saveChangesAsync()).toEqual({ applied: 3 });
    expect(h.ids.batches).toEqual([2, 1]);
    expect(h.ids.calls).toEqual([
      "addGroupMember:3:ada",
      "addGroupMember:4:ada",
      "removeGroupMember:3:7",
    ]);
  });

  it("resolves a repeated reference once per save", async () => {
    const h = ready();
    const roleSpy = vi.spyOn(h.ids, "getRoleDefinitionsAsync");
    // principalId resolves a bare string through `principals`, not `siteUsers`:
    // the reference may name a claims group, which is not a site user.
    let principalReads = 0;
    const origPaged = h.sp.getItemsPagedAsync.bind(h.sp);
    h.sp.getItemsPagedAsync = async (
      source,
      fields,
      pageSize,
      cursor,
      opts,
    ) => {
      if (source.kind === "provider" && source.key === "principals")
        principalReads++;
      return origPaged(source, fields, pageSize, cursor, opts);
    };
    for (let i = 1; i <= 5; i += 1) {
      h.identity.permissions
        .for(rowIn("Contracts", i))
        .grant("ada", "Contribute");
    }
    await h.identity.saveChangesAsync();
    expect(roleSpy).toHaveBeenCalledTimes(1);
    expect(principalReads).toBe(1);
    expect(h.ids.calls).toEqual(
      [1, 2, 3, 4, 5].map(
        (i) => `addRole:row:title:Contracts:${i}:7:${CONTRIBUTE}`,
      ),
    );
  });

  it("reports an unresolvable reference without sending anything", async () => {
    const h = ready();
    h.identity.groups.addMember("Nope", "ada");
    const error = await h.identity.saveChangesAsync().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(IdentitySaveException);
    expect(h.ids.batches).toEqual([]);
    expect(h.ids.calls).toEqual([]);
  });

  it("throws immediately and leaves the queue intact when already aborted", async () => {
    const h = ready();
    h.identity.groups.addMember("Auditors", "ada");
    const controller = new AbortController();
    controller.abort();
    await expect(
      h.identity.saveChangesAsync({ signal: controller.signal }),
    ).rejects.toBeInstanceOf(SaveAbortedException);
    expect(h.identity.hasChanges).toBe(true);
    expect(h.ids.calls).toEqual([]);
  });

  it("re-stages what did not land when aborted between chunks", async () => {
    const h = ready();
    h.ids.chunkSize = 1;
    const signal = abortDuringChunk(h, 0);
    h.identity.groups.addMember("Auditors", "ada");
    h.identity.groups.addMember("Nope", "ada"); // resolves to nothing
    h.identity.groups.addMember("Owners", "ada");
    await expect(
      h.identity.saveChangesAsync({ signal }),
    ).rejects.toBeInstanceOf(SaveAbortedException);
    expect(h.ids.calls).toEqual(["addGroupMember:3:ada"]); // chunk 1 landed
    // Unresolved work goes back too: a cancelled save reports no failures, so dropping it
    // here would lose it silently.
    expect(
      h.identity.pendingChanges.map((op) => (op as { group: unknown }).group),
    ).toEqual(["Nope", "Owners"]);
  });

  it("re-stages everything when aborted before the first request", async () => {
    const h = ready();
    const controller = new AbortController();
    const read = h.ids.getRoleDefinitionsAsync.bind(h.ids);
    vi.spyOn(h.ids, "getRoleDefinitionsAsync").mockImplementation(() => {
      controller.abort(); // while references resolve
      return read();
    });
    h.identity.permissions.for(rowIn("Contracts", 1)).grant(7, "Contribute");
    await expect(
      h.identity.saveChangesAsync({ signal: controller.signal }),
    ).rejects.toBeInstanceOf(SaveAbortedException);
    expect(h.ids.batches).toEqual([]);
    expect(h.identity.pendingChanges).toHaveLength(1);
  });

  it("reports what a lost request leaves uncertain, and re-stages nothing", async () => {
    const h = ready();
    h.ids.chunkSize = 1;
    h.ids.loseChunk = 1;
    stageThree(h);
    const error = await failureOf(h.identity.saveChangesAsync());
    expect(error.applied).toBe(1);
    expect(error.failures.map((f) => f.outcome)).toEqual([
      "unknown",
      "notSent",
    ]);
    expect(error.failures.map((f) => f.error.message)).toEqual([
      "The request failed, so this may or may not have been applied: The request was lost.",
      "Not sent, because an earlier request failed.",
    ]);
    expect(error.message).toMatch(/^2 of 3 identity operations did not/);
    expect(h.identity.hasChanges).toBe(false);
  });

  it("reports a lost request even when the save was also aborted", async () => {
    const h = ready();
    h.ids.chunkSize = 1;
    h.ids.loseChunk = 1;
    const signal = abortDuringChunk(h, 1);
    stageThree(h);
    const error = await failureOf(h.identity.saveChangesAsync({ signal }));
    expect(signal.aborted).toBe(true);
    expect(error.applied).toBe(1);
    expect(error.failures.map((f) => f.outcome)).toEqual([
      "unknown",
      "notSent",
    ]);
    expect(h.identity.hasChanges).toBe(false);
  });

  it("counts a refusal and an unresolved reference as failed", async () => {
    const h = ready();
    h.identity.groups.addMember("Nope", "ada");
    h.identity.groups.addMember("Auditors", "nobody"); // the fake refuses unknown logins
    const error = await failureOf(h.identity.saveChangesAsync());
    expect(error.failures.map((f) => f.outcome)).toEqual(["failed", "failed"]);
  });

  it("treats an operation the provider gave no result for as unknown", async () => {
    const h = ready();
    vi.spyOn(h.ids, "executeBatchAsync").mockResolvedValue([]);
    h.identity.groups.addMember("Auditors", "ada");
    const error = await failureOf(h.identity.saveChangesAsync());
    expect(error.applied).toBe(0);
    expect(error.failures.map((f) => f.outcome)).toEqual(["unknown"]);
    expect(h.identity.hasChanges).toBe(false);
  });

  describe("the permission cache", () => {
    const CONTRACT = rowIn("Contracts", 1);
    const ask = (h: Harness) =>
      h.identity.authorization.hasPermission("update", CONTRACT);

    it("is dropped when a request is lost, though nothing is known to have landed", async () => {
      const h = ready();
      await ask(h);
      h.ids.loseChunk = 0;
      h.identity.permissions.for(CONTRACT).grant(7, CONTRIBUTE);
      const error = await failureOf(h.identity.saveChangesAsync());
      expect(error.applied).toBe(0);
      await ask(h);
      expect(h.ids.reads).toHaveLength(2);
    });

    it("is dropped when an aborted save landed something", async () => {
      const h = ready();
      await ask(h);
      h.ids.chunkSize = 1;
      const signal = abortDuringChunk(h, 0);
      h.identity.permissions.for(CONTRACT).grant(7, CONTRIBUTE);
      h.identity.groups.addMember("Owners", "ada");
      await expect(
        h.identity.saveChangesAsync({ signal }),
      ).rejects.toBeInstanceOf(SaveAbortedException);
      await ask(h);
      expect(h.ids.reads).toHaveLength(2);
    });
  });
});
