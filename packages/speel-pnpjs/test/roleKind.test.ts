import { describe, it, expect } from "vitest";
import { roleKind, toRoleRecord } from "../src/identity/roleKind.js";

describe("roleKind", () => {
  it.each([
    [1, "guest"],
    [2, "reader"],
    [3, "contributor"],
    [4, "webDesigner"],
    [5, "administrator"],
    [6, "editor"],
    [7, "reviewer"],
    [8, "restrictedReader"],
    [9, "restrictedGuest"],
    [255, "system"],
    [42, "other"],
  ])("%i is %s", (n, kind) => {
    expect(roleKind(n)).toBe(kind);
  });

  it.each([0, undefined])("%s is a custom role", (n) => {
    expect(roleKind(n)).toBeUndefined();
  });
});

describe("toRoleRecord", () => {
  it("carries Kind in place of RoleTypeKind, leaving the wire record alone", () => {
    const wire = { Id: 1, Name: "Full Control", RoleTypeKind: 5 };
    expect(toRoleRecord(wire)).toStrictEqual({
      Id: 1,
      Name: "Full Control",
      Kind: "administrator",
    });
    expect(wire.RoleTypeKind).toBe(5);
  });

  it("gives a custom role no Kind at all", () => {
    expect(toRoleRecord({ Id: 2, RoleTypeKind: 0 })).toStrictEqual({ Id: 2 });
  });
});
