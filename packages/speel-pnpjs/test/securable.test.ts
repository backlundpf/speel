import { describe, it, expect } from "vitest";
import { InvalidOperationException, Principal } from "@speel/core";
import {
  diffSecurable,
  planOperations,
  type DesiredPermissions,
} from "@speel/identity";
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
      RoleAssignments: [
        { PrincipalId: 7, RoleDefinitionBindings: [{ Name: "Read" }] },
      ],
    });
    expect(RoleAssignments![0]!.member.Id).toBeUndefined();
    expect(RoleAssignments![0]!.roles).toEqual(["Read"]);
  });

  it("reads an empty bindings collection as a complete answer", () => {
    const Member = { Id: 7 };
    for (const RoleDefinitionBindings of [[], { results: [] }]) {
      const { RoleAssignments } = toSecurable({
        RoleAssignments: [{ Member, RoleDefinitionBindings }],
      });
      expect(RoleAssignments).toEqual([
        { member: expect.objectContaining(Member), roles: [] },
      ]);
    }
  });

  it("leaves the unique flag out when the record does not say", () => {
    expect(toSecurable({ RoleAssignments: [] })).toStrictEqual({
      RoleAssignments: [],
    });
    expect(
      toSecurable({ RoleAssignments: [], HasUniqueRoleAssignments: null }),
    ).toStrictEqual({ RoleAssignments: [] });
    expect(
      toSecurable({ RoleAssignments: [], HasUniqueRoleAssignments: false }),
    ).toStrictEqual({ RoleAssignments: [], HasUniqueRoleAssignments: false });
  });
});

describe("a half-read record", () => {
  const options = { ignoreRoles: SYSTEM_ROLES };
  const wantsNobody: DesiredPermissions = { inherits: false, assignments: [] };
  const wantsInherit: DesiredPermissions = { inherits: true, assignments: [] };
  const read = {
    Member: { Id: 3, Title: "Auditors" },
    RoleDefinitionBindings: [{ Name: "Read" }],
  };

  it.each([
    ["not returned", undefined],
    ["null", null],
    ["a deferred link", { __deferred: { uri: "…" } }],
    ["returned without names", [{ Id: 1073741829 }]],
  ])("is refused when one holder's roles are %s", (_case, bindings) => {
    const actual = toSecurable({
      HasUniqueRoleAssignments: true,
      RoleAssignments: [
        read,
        { Member: { Id: 9 }, RoleDefinitionBindings: bindings },
      ],
    });
    expect(actual.RoleAssignments).toBeUndefined();
    expect(() => diffSecurable(actual, wantsNobody, options)).toThrow(
      InvalidOperationException,
    );
    expect(() => planOperations(actual, wantsNobody, options)).toThrow(
      InvalidOperationException,
    );
  });

  it("is refused when it does not say whether the resource inherits", () => {
    const actual = toSecurable({
      RoleAssignments: [
        {
          Member: { Id: 9 },
          RoleDefinitionBindings: [{ Name: "Full Control" }],
        },
      ],
    });
    expect(() => diffSecurable(actual, wantsInherit, options)).toThrow(
      /HasUniqueRoleAssignments/,
    );
    expect(() => planOperations(actual, wantsInherit, options)).toThrow(
      /HasUniqueRoleAssignments/,
    );
  });
});

describe("SYSTEM_ROLES", () => {
  it("names the roles SharePoint assigns itself", () => {
    expect(SYSTEM_ROLES).toEqual([
      "Limited Access",
      "Web-Only Limited Access",
      "System.LimitedView",
      "System.LimitedEdit",
    ]);
  });
});
