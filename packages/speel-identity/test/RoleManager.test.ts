import { describe, it, expect } from "vitest";
import { build } from "./harness.js";

const CONTRIBUTE = 1073741827;

describe("RoleManager", () => {
  it("resolves a role definition by name, id, and kind", async () => {
    const h = build();
    h.ids.seedRoleDefinition({
      Id: CONTRIBUTE,
      Name: "Contribute",
      Kind: "contributor",
    });
    expect((await h.identity.roles.getByName("Contribute"))?.Id).toBe(
      CONTRIBUTE,
    );
    expect((await h.identity.roles.getById(CONTRIBUTE))?.Name).toBe(
      "Contribute",
    );
    expect((await h.identity.roles.getByKind("contributor"))?.Name).toBe(
      "Contribute",
    );
  });

  it("finds a role by kind, whatever its name", async () => {
    const h = build();
    h.ids.seedRoleDefinition({
      Id: 9,
      Name: "Contrôle total",
      Kind: "administrator",
    });
    expect((await h.identity.roles.getByKind("administrator"))?.Id).toBe(9);
  });

  it("returns null for a role that does not exist rather than throwing", async () => {
    const h = build();
    expect(await h.identity.roles.getByName("Nope")).toBeNull();
  });

  it("lists the catalogue by name", async () => {
    const h = build();
    h.ids.seedRoleDefinition({
      Id: CONTRIBUTE,
      Name: "Contribute",
      Kind: "contributor",
    });
    h.ids.seedRoleDefinition({ Id: 1073741826, Name: "Read", Kind: "reader" });
    expect([...(await h.identity.roles.allByName()).keys()].sort()).toEqual([
      "Contribute",
      "Read",
    ]);
  });
});
