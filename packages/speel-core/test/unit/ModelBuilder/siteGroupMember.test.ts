import { describe, it, expect } from "vitest";
import {
  ModelBuilder,
  Principal,
  SiteGroup,
  SiteGroupMember,
} from "../../../src/index.js";

function model() {
  const mb = new ModelBuilder();
  mb.entity(SiteGroup);
  return mb.build();
}

function nav(
  ctor: Parameters<ReturnType<typeof model>["findEntityType"]>[0],
  name: string,
) {
  return model()
    .findEntityType(ctor)!
    .navigations()
    .find((n) => n.name === name)!;
}

describe("SiteGroupMember and SiteGroup's membership/owner navigations", () => {
  it("pulls SiteGroupMember and Principal in by reference from SiteGroup", () => {
    const m = model();
    expect(m.findEntityType(SiteGroupMember)).toBeDefined();
    expect(m.findEntityType(Principal)).toBeDefined();
  });

  it("Members is an inverse collection paired with SiteGroupMember.Group", () => {
    const members = nav(SiteGroup, "Members");
    expect(members.kind).toBe("collection");
    expect(members.storage).toBe("inverse-fk");
    expect(members.foreignKey.columnName).toBe("GroupId");
    expect(members.inverse?.name).toBe("Group");
  });

  it("User and Owner are self-FK references on UserId / OwnerId", () => {
    const user = nav(SiteGroupMember, "User");
    const owner = nav(SiteGroup, "Owner");
    expect(user.storage).toBe("self-fk-scalar");
    expect(user.foreignKey.propertyName).toBe("UserId");
    expect(owner.storage).toBe("self-fk-scalar");
    expect(owner.foreignKey.propertyName).toBe("OwnerId");
    expect(owner.target.ctor).toBe(Principal);
  });

  it("SiteGroupMember reads the siteGroupMembers provider source", () => {
    expect(model().findEntityType(SiteGroupMember)!.source).toEqual({
      kind: "provider",
      key: "siteGroupMembers",
    });
  });

  it("columnNames carry the FKs and the flag", () => {
    const m = model();
    expect(m.findEntityType(SiteGroup)!.columnNames).toEqual(
      expect.arrayContaining(["OwnerId", "CanCurrentUserViewMembership"]),
    );
    expect(m.findEntityType(SiteGroupMember)!.columnNames).toEqual(
      expect.arrayContaining(["GroupId", "UserId"]),
    );
  });
});
