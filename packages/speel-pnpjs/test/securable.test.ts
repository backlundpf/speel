import { describe, it, expect } from "vitest";
import { Principal } from "@speel/core";
import { SYSTEM_ROLES, toSecurable } from "../src/index.js";

describe("toSecurable", () => {
  it("converts SharePoint's payload, bare or wrapped, and keeps Limited Access", () => {
    const rows = [
      {
        Member: { Id: 3, Title: "Auditors", PrincipalType: 8 },
        RoleDefinitionBindings: {
          results: [
            { Id: 1, Name: "Read" },
            { Id: 2, Name: "Limited Access" },
          ],
        },
      },
    ];
    const expected = {
      HasUniqueRoleAssignments: true,
      RoleAssignments: [
        {
          member: expect.objectContaining({
            Id: 3,
            Title: "Auditors",
            PrincipalType: 8,
          }),
          roles: ["Read", "Limited Access"],
        },
      ],
    };
    expect(
      toSecurable({ HasUniqueRoleAssignments: true, RoleAssignments: rows }),
    ).toEqual(expected);
    expect(
      toSecurable({
        HasUniqueRoleAssignments: true,
        RoleAssignments: { results: rows },
      }),
    ).toEqual(expected);
  });

  it("builds a core Principal from the member's columns, and only those", () => {
    const { RoleAssignments } = toSecurable({
      RoleAssignments: [
        {
          Member: {
            Id: 7,
            Title: "Ada",
            LoginName: "i:0#.f|membership|ada@contoso.com",
            Email: "ada@contoso.com",
            PrincipalType: 1,
            IsHiddenInUI: false,
          },
          RoleDefinitionBindings: [{ Name: "Read" }],
        },
      ],
    });
    const member = RoleAssignments![0]!.member;
    expect(member).toBeInstanceOf(Principal);
    expect({ ...member }).toEqual({
      Id: 7,
      Title: "Ada",
      LoginName: "i:0#.f|membership|ada@contoso.com",
      Email: "ada@contoso.com",
      PrincipalType: 1,
    });
  });

  it("leaves assignments that were never expanded unloaded rather than empty", () => {
    // SharePoint answers an unexpanded navigation with nothing, or with a deferred link.
    expect(
      toSecurable({ HasUniqueRoleAssignments: false }).RoleAssignments,
    ).toBeUndefined();
    expect(
      toSecurable({ RoleAssignments: { __deferred: { uri: "…" } } })
        .RoleAssignments,
    ).toBeUndefined();
    expect(toSecurable({ RoleAssignments: [] }).RoleAssignments).toEqual([]);
  });

  it("reads an assignment with no expanded member as an empty principal, not a crash", () => {
    const { RoleAssignments } = toSecurable({
      RoleAssignments: [{ PrincipalId: 7 }],
    });
    expect(RoleAssignments![0]!.member.Id).toBeUndefined();
    expect(RoleAssignments![0]!.roles).toEqual([]);
  });
});

describe("SYSTEM_ROLES", () => {
  it("names the roles SharePoint assigns itself", () => {
    expect(SYSTEM_ROLES).toEqual([
      "Limited Access",
      "System.LimitedView",
      "System.LimitedEdit",
    ]);
  });
});
