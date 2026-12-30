import { describe, it, expect, vi } from "vitest";
import { SharePointIdentityProvider } from "../src/identity/SharePointIdentityProvider.js";
import { itemIn, list, web } from "../src/identity/resources.js";

// A structural double whose securables record which scope they were addressed as, so the
// tests assert the pnp path each method takes rather than the values it passes through.
function makeFakeSp() {
  const calls: string[] = [];

  const securable = (scope: string): Record<string, unknown> => ({
    // PnP's `using` adds behaviors and returns the same queryable (reads add no-store).
    using(): unknown {
      return this;
    },
    getCurrentUserEffectivePermissions: async () => {
      calls.push(`effectiveCurrent:${scope}`);
      return { High: 0, Low: 2 };
    },
    getUserEffectivePermissions: async (login: string) => {
      calls.push(`effectiveUser:${scope}:${login}`);
      return { High: 0, Low: 1 };
    },
    breakRoleInheritance: async (copy: boolean, clear: boolean) => {
      calls.push(`break:${scope}:${copy}:${clear}`);
    },
    resetRoleInheritance: async () => {
      calls.push(`reset:${scope}`);
    },
    select: (...selects: string[]) => ({
      expand:
        (...expands: string[]) =>
        async () => {
          calls.push(
            `securable:${scope}:${selects.join(",")}|${expands.join(",")}`,
          );
          return {
            HasUniqueRoleAssignments: true,
            RoleAssignments: [
              {
                Member: { Id: 3 },
                RoleDefinitionBindings: [{ Id: 1, Name: "Read" }],
              },
            ],
          };
        },
    }),
    roleAssignments: Object.assign(() => undefined, {
      add: vi.fn(async (principalId: number, roleDefId: number) => {
        calls.push(`addRole:${scope}:${principalId}:${roleDefId}`);
      }),
      remove: vi.fn(async (principalId: number, roleDefId: number) => {
        calls.push(`removeRole:${scope}:${principalId}:${roleDefId}`);
      }),
    }),
  });

  const web = Object.assign(securable("web"), {
    lists: {
      getByTitle: (title: string) =>
        Object.assign(securable(`list:${title}`), {
          items: { getById: (id: number) => securable(`item:${title}:${id}`) },
        }),
      getById: (guid: string) =>
        Object.assign(securable(`listId:${guid}`), {
          items: { getById: (id: number) => securable(`itemOf:${guid}:${id}`) },
        }),
    },
  });

  return { sp: { web }, calls };
}

function build() {
  const { sp, calls } = makeFakeSp();
  return { provider: new SharePointIdentityProvider(sp as never), calls };
}

describe("SharePointIdentityProvider.callerRoleOnBreak", () => {
  it("says SharePoint leaves the caller an administrator after a break", () => {
    expect(build().provider.callerRoleOnBreak).toBe("administrator");
  });
});

describe("SharePointIdentityProvider permissions", () => {
  it("addresses the web, a list, and an item as securables", async () => {
    const { provider, calls } = build();
    await provider.getEffectivePermissionsAsync(web());
    await provider.getEffectivePermissionsAsync(list("Contracts"));
    await provider.getEffectivePermissionsAsync(itemIn("Contracts", 4));
    expect(calls).toEqual([
      "effectiveCurrent:web",
      "effectiveCurrent:list:Contracts",
      "effectiveCurrent:item:Contracts:4",
    ]);
  });

  it("addresses a list bound by id, and an item in it, by that id", async () => {
    const { provider, calls } = build();
    const source = { kind: "id", value: "a-guid" } as const;
    await provider.getEffectivePermissionsAsync({ kind: "source", source });
    await provider.getEffectivePermissionsAsync({ kind: "row", source, id: 4 });
    expect(calls).toEqual([
      "effectiveCurrent:listId:a-guid",
      "effectiveCurrent:itemOf:a-guid:4",
    ]);
  });

  it("reads another user's permissions when a login is supplied", async () => {
    const { provider, calls } = build();
    await provider.getEffectivePermissionsAsync(list("Contracts"), "ada");
    expect(calls).toEqual(["effectiveUser:list:Contracts:ada"]);
  });

  it("answers with the names the mask holds", async () => {
    const { provider } = build();
    // The double's masks: AddListItems alone for the current user, ViewListItems for another.
    const mine = await provider.getEffectivePermissionsAsync(web());
    const theirs = await provider.getEffectivePermissionsAsync(web(), "ada");
    expect([...mine].sort()).toEqual(["addListItems", "create"]);
    expect([...theirs].sort()).toEqual(["read", "viewListItems"]);
  });

  it("reads a securable's unique flag and expanded assignments in one request", async () => {
    const { provider, calls } = build();
    const rec = await provider.getSecurableAsync(itemIn("Tasks", 12));
    expect(rec).toEqual({
      HasUniqueRoleAssignments: true,
      RoleAssignments: [
        { member: expect.objectContaining({ Id: 3 }), roles: ["Read"] },
      ],
    });
    await provider.getSecurableAsync(web());
    expect(calls).toEqual([
      "securable:item:Tasks:12:HasUniqueRoleAssignments,RoleAssignments/Member,RoleAssignments/RoleDefinitionBindings|RoleAssignments/Member,RoleAssignments/RoleDefinitionBindings",
      "securable:web:HasUniqueRoleAssignments,RoleAssignments/Member,RoleAssignments/RoleDefinitionBindings|RoleAssignments/Member,RoleAssignments/RoleDefinitionBindings",
    ]);
  });

  // Permission mutations now travel only through executeBatchAsync — covered by
  // SharePointIdentityProvider.batch.test.ts.
});
