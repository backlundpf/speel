import { describe, it, expect, vi } from "vitest";
import type { IdentityBatchOperation } from "@speel/identity";
import { SharePointIdentityProvider } from "../src/identity/SharePointIdentityProvider.js";
import { itemIn, list, web } from "../src/identity/resources.js";

const LIMITED_ACCESS = 1073741825;
const CANNOT_GRANT =
  "You cannot grant a user the Limited Access permission level.";

// A structural double in the style of SharePointIdentityProvider.permissions.test.ts:
// securables record which scope they were addressed as, and `batched()` hands back the same
// object plus an execute that records its own marker, so ordering is assertable.
// `execute` stands in for sending the nth batch (0-based); by default it succeeds.
function makeFakeSp(
  execute: (batch: number) => Promise<void> = () => Promise.resolve(),
) {
  const calls: string[] = [];
  let executed = 0;

  const securable = (scope: string) => ({
    breakRoleInheritance: async (copy: boolean, clear: boolean) => {
      calls.push(`break:${scope}:${copy}:${clear}`);
    },
    resetRoleInheritance: async () => {
      calls.push(`reset:${scope}`);
    },
    roleAssignments: {
      add: async (principalId: number, roleDefId: number) => {
        if (roleDefId === LIMITED_ACCESS) {
          throw Object.assign(new Error(CANNOT_GRANT), { status: 400 });
        }
        calls.push(`addRole:${scope}:${principalId}:${roleDefId}`);
      },
      remove: async (principalId: number, roleDefId: number) => {
        calls.push(`removeRole:${scope}:${principalId}:${roleDefId}`);
      },
    },
  });

  const web = Object.assign(securable("web"), {
    lists: {
      getByTitle: (title: string) =>
        Object.assign(securable(`list:${title}`), {
          items: { getById: (id: number) => securable(`item:${title}:${id}`) },
        }),
    },
    siteGroups: {
      getById: (groupId: number) => ({
        users: {
          add: async (loginName: string) => {
            if (loginName === "reject-me") {
              throw Object.assign(new Error("boom"), { status: 404 });
            }
            if (loginName === "unsettled") {
              calls.push(`addMember:${groupId}:${loginName}`);
              return new Promise<void>(() => {});
            }
            calls.push(`addMember:${groupId}:${loginName}`);
          },
          removeById: async (userId: number) => {
            calls.push(`removeMember:${groupId}:${userId}`);
          },
        },
      }),
    },
  });

  const sp = {
    web,
    batched: () => [
      sp,
      async () => {
        calls.push("$execute");
        await execute(executed++);
      },
    ],
  };
  return { sp, calls };
}

const CONTRACTS = list("Contracts");

describe("SharePointIdentityProvider.executeBatchAsync", () => {
  it("queues every op kind on one batch and correlates results by token", async () => {
    const { sp, calls } = makeFakeSp();
    const provider = new SharePointIdentityProvider(sp as never);
    const ops: IdentityBatchOperation[] = [
      {
        kind: "breakInheritance",
        resource: CONTRACTS,
        copyExisting: true,
        resetDescendants: true,
        clientToken: "t1",
      },
      {
        kind: "grant",
        resource: CONTRACTS,
        principalId: 7,
        roleDefinitionId: 1073741827,
        clientToken: "t2",
      },
      {
        kind: "revoke",
        resource: itemIn("Contracts", 4),
        principalId: 7,
        roleDefinitionId: 1073741827,
        clientToken: "t3",
      },
      {
        kind: "resetInheritance",
        resource: web(),
        clientToken: "t4",
      },
      {
        kind: "addGroupMember",
        groupId: 3,
        loginName: "ada",
        clientToken: "t5",
      },
      { kind: "removeGroupMember", groupId: 3, userId: 7, clientToken: "t6" },
    ];
    const results = await provider.executeBatchAsync(ops);
    expect(results.map((r) => `${r.clientToken}:${r.kind}`)).toEqual([
      "t1:success",
      "t2:success",
      "t3:success",
      "t4:success",
      "t5:success",
      "t6:success",
    ]);
    expect(calls).toEqual([
      "break:list:Contracts:true:true",
      "addRole:list:Contracts:7:1073741827",
      "removeRole:item:Contracts:4:7:1073741827",
      "reset:web",
      "addMember:3:ada",
      "removeMember:3:7",
      "$execute",
    ]);
  });

  it("maps a rejection to a failure result without disturbing its neighbors", async () => {
    const { sp } = makeFakeSp();
    const provider = new SharePointIdentityProvider(sp as never);
    const results = await provider.executeBatchAsync([
      {
        kind: "addGroupMember",
        groupId: 3,
        loginName: "reject-me",
        clientToken: "t1",
      },
      {
        kind: "addGroupMember",
        groupId: 3,
        loginName: "ada",
        clientToken: "t2",
      },
    ]);
    expect(results[0]).toEqual({
      kind: "failure",
      clientToken: "t1",
      status: 404,
      body: "boom",
    });
    expect(results[1]).toEqual({ kind: "success", clientToken: "t2" });
  });

  it("does nothing at all for an empty op list", async () => {
    const { sp, calls } = makeFakeSp();
    const provider = new SharePointIdentityProvider(sp as never);
    expect(await provider.executeBatchAsync([])).toEqual([]);
    expect(calls).toEqual([]); // no batch created, no $execute
  });

  // Never-settling requests make a wrong implementation hang, hence the short timeouts.
  describe("past one request's limit", () => {
    const adds = (count: number, loginName = "ada"): IdentityBatchOperation[] =>
      Array.from({ length: count }, (_, i) => ({
        kind: "addGroupMember",
        groupId: i + 1,
        loginName,
        clientToken: `t${i + 1}`,
      }));

    it("enrolls each chunk only after the one before it has executed", async () => {
      const { sp, calls } = makeFakeSp();
      const batched = vi.spyOn(sp, "batched");
      const provider = new SharePointIdentityProvider(sp as never);
      const ops = adds(101);
      const results = await provider.executeBatchAsync(ops);

      expect(calls).toEqual([
        ...ops.slice(0, 100).map((_, i) => `addMember:${i + 1}:ada`),
        "$execute",
        "addMember:101:ada",
        "$execute",
      ]);
      expect(results).toEqual(
        ops.map((op) => ({ kind: "success", clientToken: op.clientToken })),
      );
      // PnPjs would split at 20 by itself.
      expect(batched.mock.calls).toEqual([
        [{ maxRequests: 100 }],
        [{ maxRequests: 100 }],
      ]);
    }, 1000);

    it("sends nothing more once aborted, and reports what already went", async () => {
      const controller = new AbortController();
      const { sp, calls } = makeFakeSp(async () => controller.abort());
      const provider = new SharePointIdentityProvider(sp as never);
      const results = await provider.executeBatchAsync(adds(101), {
        signal: controller.signal,
      });

      expect(results.slice(0, 100).every((r) => r.kind === "success")).toBe(
        true,
      );
      expect(results.slice(100)).toEqual([
        { kind: "notSent", clientToken: "t101" },
      ]);
      expect(calls).not.toContain("addMember:101:ada");
      expect(calls.filter((c) => c === "$execute")).toHaveLength(1);
    }, 1000);

    it("sends nothing at all when already aborted", async () => {
      const { sp, calls } = makeFakeSp();
      const provider = new SharePointIdentityProvider(sp as never);
      const results = await provider.executeBatchAsync(adds(2), {
        signal: AbortSignal.abort(),
      });
      expect(results).toEqual([
        { kind: "notSent", clientToken: "t1" },
        { kind: "notSent", clientToken: "t2" },
      ]);
      expect(calls).toEqual([]);
    }, 1000);

    it("stops at a lost request, whose own promises never settle", async () => {
      const { sp, calls } = makeFakeSp(() =>
        Promise.reject(new Error("offline")),
      );
      const provider = new SharePointIdentityProvider(sp as never);
      const results = await provider.executeBatchAsync(adds(101, "unsettled"));

      expect(results).toHaveLength(101);
      expect(results.slice(0, 100)).toEqual(
        adds(100).map((op) => ({
          kind: "unknown",
          clientToken: op.clientToken,
          body: "offline",
        })),
      );
      expect(results[100]).toEqual({ kind: "notSent", clientToken: "t101" });
      expect(calls).not.toContain("addMember:101:unsettled");
      expect(calls.filter((c) => c === "$execute")).toHaveLength(1);
    }, 1000);

    it("keeps what landed before a later request was lost", async () => {
      const { sp } = makeFakeSp((batch) =>
        batch === 1 ? Promise.reject(new Error("offline")) : Promise.resolve(),
      );
      const provider = new SharePointIdentityProvider(sp as never);
      const kinds = (await provider.executeBatchAsync(adds(201))).map(
        (r) => r.kind,
      );
      expect(kinds).toEqual([
        ...Array<string>(100).fill("success"),
        ...Array<string>(100).fill("unknown"),
        "notSent",
      ]);
    }, 1000);
  });

  it("reports a role SharePoint refuses to grant with SharePoint's own words", async () => {
    const { sp } = makeFakeSp();
    const provider = new SharePointIdentityProvider(sp as never);
    const grant = (roleDefinitionId: number, clientToken: string) =>
      ({
        kind: "grant",
        resource: CONTRACTS,
        principalId: 7,
        roleDefinitionId,
        clientToken,
      }) as const;
    const results = await provider.executeBatchAsync([
      grant(1073741827, "t1"),
      grant(LIMITED_ACCESS, "t2"),
      grant(1073741826, "t3"),
    ]);
    expect(results).toEqual([
      { kind: "success", clientToken: "t1" },
      { kind: "failure", clientToken: "t2", status: 400, body: CANNOT_GRANT },
      { kind: "success", clientToken: "t3" },
    ]);
  });
});
