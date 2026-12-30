import { describe, it, expect } from "vitest";
import { FakeIdentityProvider } from "../src/testing/FakeIdentityProvider.js";
import { source } from "./platform.js";

const CONTRACTS = source("Contracts");
const OTHER = source("Other");

describe("FakeIdentityProvider permissions", () => {
  it("answers from what was seeded for the resource", async () => {
    const p = new FakeIdentityProvider();
    p.seedPermissions(CONTRACTS, ["read", "create"]);
    expect([...(await p.getEffectivePermissionsAsync(CONTRACTS))]).toEqual([
      "read",
      "create",
    ]);
  });

  it("scopes permissions per resource", async () => {
    const p = new FakeIdentityProvider();
    p.seedPermissions(CONTRACTS, ["create"]);
    expect((await p.getEffectivePermissionsAsync(OTHER)).size).toBe(0);
  });

  it("prefers a per-user seeding over the wildcard", async () => {
    const p = new FakeIdentityProvider();
    p.seedPermissions(CONTRACTS, ["create"]); // everyone
    p.seedPermissions(CONTRACTS, [], "ada"); // …except Ada
    const ada = await p.getEffectivePermissionsAsync(CONTRACTS, "ada");
    const grace = await p.getEffectivePermissionsAsync(CONTRACTS, "grace");
    expect(ada.has("create")).toBe(false);
    expect(grace.has("create")).toBe(true);
  });

  it("records reads apart from mutations", async () => {
    const p = new FakeIdentityProvider();
    await p.getEffectivePermissionsAsync(CONTRACTS, "ada");
    expect(p.reads).toEqual(["title:Contracts|ada"]);
    expect(p.calls).toEqual([]);
  });

  it("records each mutation with its resource", async () => {
    const p = new FakeIdentityProvider();
    await p.executeBatchAsync([
      {
        kind: "breakInheritance",
        resource: CONTRACTS,
        copyExisting: true,
        resetDescendants: false,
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
        resource: CONTRACTS,
        principalId: 7,
        roleDefinitionId: 1073741827,
        clientToken: "t3",
      },
      { kind: "resetInheritance", resource: CONTRACTS, clientToken: "t4" },
    ]);
    expect(p.calls).toEqual([
      "breakInheritance:title:Contracts:true:false",
      "addRole:title:Contracts:7:1073741827",
      "removeRole:title:Contracts:7:1073741827",
      "resetInheritance:title:Contracts",
    ]);
  });

  it("returns seeded role assignments", async () => {
    const p = new FakeIdentityProvider();
    const held = [{ member: { Id: 7 }, roles: ["Read"] }];
    p.seedRoleAssignments(CONTRACTS, held);
    expect((await p.getSecurableAsync(CONTRACTS)).RoleAssignments).toEqual(
      held,
    );
    expect((await p.getSecurableAsync(OTHER)).RoleAssignments).toEqual([]);
  });
});
