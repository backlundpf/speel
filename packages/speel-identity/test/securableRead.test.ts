import { describe, it, expect } from "vitest";
import { initSpeelDbContext, Principal } from "@speel/core";
import { FakeStorageProvider } from "@speel/core/testing";
import { IdentityDbContext } from "../src/IdentityDbContext.js";
import { initSpeelIdentity } from "../src/initSpeelIdentity.js";
import {
  applySecurable,
  diffSecurable,
  planOperations,
  type DesiredPermissions,
} from "../src/Permissions/reconcile.js";
import { FakeIdentityProvider } from "../src/testing/FakeIdentityProvider.js";
import { itemIn, list, web } from "../src/Permissions/resources.js";

class Ctx extends IdentityDbContext {}

const options = { ignoreRoles: [] };

const FULL_CONTROL_ID = 1073741829;
const READ_ID = 1073741826;

function principal(id: number, title: string, type = 8): Principal {
  const p = new Principal();
  p.Id = id;
  p.Title = title;
  p.PrincipalType = type;
  return p;
}
const owners = principal(3, "Owners");
const customer = principal(40, "Contoso (customer)");

function build() {
  const ids = new FakeIdentityProvider();
  const ctx = initSpeelDbContext(Ctx, (b) =>
    b.useProvider(new FakeStorageProvider()),
  );
  const identity = initSpeelIdentity(ctx, (b) => b.useProvider(ids));
  ids.seedRoleDefinition({ Id: READ_ID, Name: "Read" });
  ids.seedRoleDefinition({
    Id: FULL_CONTROL_ID,
    Name: "Full Control",
    Kind: "administrator",
  });
  return { ids, identity };
}

const ownersOnly: DesiredPermissions = {
  inherits: false,
  assignments: [{ member: owners, roles: ["Full Control"] }],
};

describe("permissions.for(resource).securable()", () => {
  it("reads an item's unique state in the shape the diff takes", async () => {
    const { ids, identity } = build();
    ids.seedResourceSecurable(
      { kind: "item", list: "Projects", id: 5 },
      {
        unique: true,
        assignments: [{ member: owners, roles: ["Full Control"] }],
      },
    );

    const snap = await identity.permissions
      .for(itemIn("Projects", 5))
      .securable();

    expect(snap.HasUniqueRoleAssignments).toBe(true);
    expect(snap.RoleAssignments?.map((a) => a.member.Id)).toEqual([3]);
    expect(snap.RoleAssignments?.[0]?.roles).toEqual(["Full Control"]);
    expect(diffSecurable(snap, ownersOnly, options).status).toBe("matches");
  });

  it("reads a list that inherits, and the web", async () => {
    const { identity } = build();
    const tags = await identity.permissions.for(list("Tags")).securable();
    expect(tags.HasUniqueRoleAssignments).toBe(false);
    expect(tags.RoleAssignments).toEqual([]);
    const site = await identity.permissions.for(web()).securable();
    expect(site.RoleAssignments).toEqual([]);
  });

  it("a fresh read after applying a plan diffs as matching", async () => {
    const { ids, identity } = build();
    const folder = itemIn("Tasks", 12);
    const desired: DesiredPermissions = {
      inherits: false,
      assignments: [
        { member: owners, roles: ["Full Control"] },
        { member: customer, roles: ["Read"] },
      ],
    };
    const before = await identity.permissions.for(folder).securable();
    expect(diffSecurable(before, desired, options).status).toBe("drift");

    const result = await applySecurable(
      identity,
      folder,
      planOperations(before, desired, options),
    );
    expect(result.ok).toBe(true);

    const after = await identity.permissions.for(folder).securable();
    expect(diffSecurable(after, desired, options).status).toBe("matches");
    expect(planOperations(after, desired, options)).toEqual([]);
    expect(ids.reads.filter((r) => r.startsWith("securable:"))).toEqual([
      "securable:item:Tasks:12",
      "securable:item:Tasks:12",
    ]);
  });

  it("reset makes a unique securable inherit again", async () => {
    const { ids, identity } = build();
    const status = itemIn("ProjectStatuses", 9);
    ids.seedResourceSecurable(
      { kind: "item", list: "ProjectStatuses", id: 9 },
      {
        unique: true,
        assignments: [{ member: owners, roles: ["Full Control"] }],
      },
    );
    const inherit: DesiredPermissions = { inherits: true, assignments: [] };
    const before = await identity.permissions.for(status).securable();
    await applySecurable(
      identity,
      status,
      planOperations(before, inherit, options),
    );
    const after = await identity.permissions.for(status).securable();
    expect(diffSecurable(after, inherit, options).status).toBe("matches");
  });
});
