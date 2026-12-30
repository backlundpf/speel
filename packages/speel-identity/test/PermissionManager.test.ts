import { describe, it, expect } from "vitest";
import { InvalidOperationException } from "@speel/core";
import { diffSecurable } from "../src/Permissions/reconcile.js";
import { build, seedGroup, seedUser, type Harness } from "./harness.js";
import { UserSetting } from "../src/Settings/UserSetting.js";
import { root } from "../src/Permissions/resources.js";
import { source } from "./platform.js";

const CONTRIBUTE = 1073741827;

function ready(): Harness {
  const h = build();
  seedUser(h, { Id: 7, Title: "Ada", LoginName: "ada" });
  seedGroup(h, { Id: 3, Title: "Auditors" });
  h.ids.seedRoleDefinition({
    Id: CONTRIBUTE,
    Name: "Contribute",
    Kind: "contributor",
  });
  return h;
}

describe("PermissionManager", () => {
  it("stages every mutation and applies none of them until save", async () => {
    const h = ready();
    h.identity.permissions
      .for(source("Contracts"))
      .breakInheritance()
      .grant("ada", "Contribute");

    expect(h.identity.hasChanges).toBe(true);
    expect(h.ids.calls).toEqual([]);

    await h.identity.saveChangesAsync();
    expect(h.ids.calls).toEqual([
      "breakInheritance:title:Contracts:true:false",
      `addRole:title:Contracts:7:${CONTRIBUTE}`,
    ]);
  });

  it("grants to a group as readily as to a person", async () => {
    const h = ready();
    h.identity.permissions.for(root()).grant("Auditors", "Contribute");
    await h.identity.saveChangesAsync();
    expect(h.ids.calls).toEqual([`addRole:root:3:${CONTRIBUTE}`]);
  });

  it("grants to a claims security group, which no site-group listing holds", async () => {
    // A claims security group — "Everyone except external users" is the canonical
    // one — lives in `web/siteusers` with PrincipalType 4 and appears in
    // `web/siteGroups` not at all. So the group-title fallback cannot save this
    // lookup: the by-login read has to answer it, and it has to answer as a
    // Principal, because a group is not a SiteUser.
    const h = ready();
    const claim = "c:0-.f|rolemanager|spo-grid-all-users/1a2b3c";
    h.sp.seedPrincipal({
      Id: 20,
      Title: "Everyone except external users",
      LoginName: claim,
      PrincipalType: 4,
    });

    h.identity.permissions.for(root()).grant(claim, "Contribute");
    await h.identity.saveChangesAsync();
    expect(h.ids.calls).toEqual([`addRole:root:20:${CONTRIBUTE}`]);
  });

  it("still refuses a login the site has never seen", async () => {
    // The by-login read widening to Principal must not turn a genuine miss into a
    // silent success — the throw is the only thing standing between a typo'd claim
    // and a permission grant that goes to nobody.
    const h = ready();
    h.identity.permissions
      .for(root())
      .grant("c:0-.f|rolemanager|nobody", "Contribute");
    await expect(h.identity.saveChangesAsync()).rejects.toThrow(
      /No principal with login/,
    );
  });

  it("accepts a role by id and a principal by id", async () => {
    const h = ready();
    h.identity.permissions.for(source("Contracts")).grant(7, CONTRIBUTE);
    await h.identity.saveChangesAsync();
    expect(h.ids.calls).toEqual([`addRole:title:Contracts:7:${CONTRIBUTE}`]);
  });

  it("revokes and resets", async () => {
    const h = ready();
    h.identity.permissions.for(source("Contracts")).revoke("ada", "Contribute");
    h.identity.permissions.for(source("Contracts")).resetInheritance();
    await h.identity.saveChangesAsync();
    expect(h.ids.calls).toEqual([
      `removeRole:title:Contracts:7:${CONTRIBUTE}`,
      "resetInheritance:title:Contracts",
    ]);
  });

  it("carries the inheritance options through", async () => {
    const h = ready();
    h.identity.permissions
      .for(root())
      .breakInheritance({ copyExisting: false, resetDescendants: true });
    await h.identity.saveChangesAsync();
    expect(h.ids.calls).toEqual(["breakInheritance:root:false:true"]);
  });

  it("names an unknown role rather than granting nothing quietly", async () => {
    const h = ready();
    h.identity.permissions.for(root()).grant("ada", "Nonexistent");
    const error = await h.identity.saveChangesAsync().catch((e: unknown) => e);
    expect((error as Error).message).toMatch(/Nonexistent/);
  });

  it("names an unknown principal", async () => {
    const h = ready();
    h.identity.permissions.for(root()).grant("ghost", "Contribute");
    const error = await h.identity.saveChangesAsync().catch((e: unknown) => e);
    expect((error as Error).message).toMatch(/ghost/);
  });

  it("reads assignments immediately, without a save", async () => {
    const h = ready();
    h.ids.seedRoleAssignments(source("Contracts"), [
      {
        member: {
          Id: 7,
          Title: "Auditors",
          LoginName: "c:0(.s|true",
          PrincipalType: 8,
        },
        roles: ["Contribute", "Read"],
      },
    ]);

    const assignments = await h.identity.permissions
      .for(source("Contracts"))
      .assignments();

    expect(assignments).toHaveLength(1);
    expect(assignments[0]!.member.Id).toBe(7);
    expect(assignments[0]!.member.Title).toBe("Auditors");
    expect(assignments[0]!.member.PrincipalType).toBe(8);
    expect(assignments[0]!.roles).toEqual(["Contribute", "Read"]);
    expect(h.identity.hasChanges).toBe(false);
  });

  it("refuses to report assignments the provider did not return", async () => {
    const h = ready();
    h.ids.getSecurableAsync = () =>
      Promise.resolve({ HasUniqueRoleAssignments: true });
    const contracts = h.identity.permissions.for(source("Contracts"));

    const refused = await contracts.assignments().catch((e: unknown) => e);
    expect(refused).toBeInstanceOf(InvalidOperationException);
    expect((refused as Error).message).toMatch(
      /did not return the role assignments/,
    );
    expect((await contracts.securable()).RoleAssignments).toBeUndefined();
  });

  it("does not claim a resource inherits when the provider did not say", async () => {
    const h = ready();
    h.ids.getSecurableAsync = () => Promise.resolve({ RoleAssignments: [] });
    const contracts = h.identity.permissions.for(source("Contracts"));

    const read = await contracts.securable();
    expect(read).toStrictEqual({ RoleAssignments: [] });
    const inherit = { inherits: true, assignments: [] };
    expect(() => diffSecurable(read, inherit, { ignoreRoles: [] })).toThrow(
      InvalidOperationException,
    );
    // Who holds what was answered in full.
    expect(await contracts.assignments()).toEqual([]);
  });

  it("refuses an unsaved entity as a resource", async () => {
    const h = ready();
    expect(() =>
      h.identity.permissions.for(new UserSetting()).assignments(),
    ).toThrow(InvalidOperationException);
  });
});
