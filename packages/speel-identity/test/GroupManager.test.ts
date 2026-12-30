import { describe, it, expect } from "vitest";
import { InvalidOperationException } from "@speel/core";
import { GroupOwnerNotSetException } from "../src/index.js";
import { SiteGroup } from "@speel/core";
import {
  build,
  seedGroup,
  seedMembership,
  seedUser,
  type Harness,
} from "./harness.js";

function withAuditors(): Harness {
  const h = build();
  seedUser(h, { Id: 7, Title: "Ada", LoginName: "ada" });
  seedGroup(h, { Id: 3, Title: "Auditors" });
  seedGroup(h, { Id: 4, Title: "Owners" });
  seedMembership(h, 3, 7);
  return h;
}

describe("GroupManager", () => {
  it("getByName reads the siteGroups set by Title", async () => {
    const h = build();
    seedGroup(h, { Id: 5, Title: "Auditors" });
    expect((await h.identity.groups.getByName("Auditors"))?.Id).toBe(5);
    expect(await h.identity.groups.getByName("Nope")).toBeNull();
  });

  it("lists members by title, by id, and by entity", async () => {
    const h = withAuditors();
    const byEntity = new SiteGroup();
    byEntity.Id = 3;
    expect(
      (await h.identity.groups.members("Auditors")).map((u) => u.Id),
    ).toEqual([7]);
    expect((await h.identity.groups.members(3)).map((u) => u.Id)).toEqual([7]);
    expect(
      (await h.identity.groups.members(byEntity)).map((u) => u.Id),
    ).toEqual([7]);
  });

  it("lists the groups a user belongs to", async () => {
    const h = withAuditors();
    expect((await h.identity.groups.groupsFor(7)).map((g) => g.Title)).toEqual([
      "Auditors",
    ]);
  });

  it("answers isMember for the current user by default", async () => {
    const h = withAuditors();
    h.ids.setCurrentUser({ Id: 7, Title: "Ada", LoginName: "ada" });
    expect(await h.identity.groups.isMember("Auditors")).toBe(true);
    expect(await h.identity.groups.isMember("Owners")).toBe(false);
  });

  it("answers isMember for someone else when asked", async () => {
    const h = withAuditors();
    seedUser(h, { Id: 8, Title: "Grace", LoginName: "grace" });
    h.ids.setCurrentUser({ Id: 7, LoginName: "ada" });
    expect(await h.identity.groups.isMember("Auditors", 8)).toBe(false);
    expect(await h.identity.groups.isMember("Auditors", "ada")).toBe(true);
  });

  it("reads the whole group list through the context", async () => {
    const h = withAuditors();
    expect((await h.identity.groups.all()).map((g) => g.Title).sort()).toEqual([
      "Auditors",
      "Owners",
    ]);
    expect((await h.identity.groups.get("Auditors"))?.Id).toBe(3);
  });

  it("names the group it could not find rather than failing anonymously", async () => {
    const h = withAuditors();
    await expect(h.identity.groups.members("Nope")).rejects.toThrow(
      InvalidOperationException,
    );
    await expect(h.identity.groups.members("Nope")).rejects.toThrow(/Nope/);
  });

  it("names the login it could not resolve", async () => {
    const h = withAuditors();
    await expect(h.identity.groups.groupsFor("ghost")).rejects.toThrow(/ghost/);
  });

  it("members() throws naming the group when its membership is hidden", async () => {
    const h = withAuditors();
    seedGroup(h, {
      Id: 5,
      Title: "Board",
      CanCurrentUserViewMembership: false,
    });
    seedMembership(h, 5, 7);
    await expect(h.identity.groups.members("Board")).rejects.toThrow(
      InvalidOperationException,
    );
    await expect(h.identity.groups.members(5)).rejects.toThrow(
      /Board.*not visible/,
    );
  });

  it("allWithMembers() returns a hidden group with members [] and its flag false", async () => {
    const h = build();
    seedUser(h, { Id: 7, Title: "Ada", LoginName: "ada" });
    seedGroup(h, {
      Id: 5,
      Title: "Board",
      CanCurrentUserViewMembership: false,
    });
    seedMembership(h, 5, 7);

    const [board] = await h.identity.groups.allWithMembers();

    expect(board!.members).toEqual([]);
    expect(board!.group.CanCurrentUserViewMembership).toBe(false);
  });

  it("allWithMembers() survives a hidden group among visible ones (#128)", async () => {
    const h = withAuditors();
    seedGroup(h, {
      Id: 5,
      Title: "Board",
      CanCurrentUserViewMembership: false,
    });
    seedMembership(h, 5, 7);

    const all = await h.identity.groups.allWithMembers();

    expect(
      all.map((m) => [m.group.Title, m.members.map((u) => u.Title)]),
    ).toEqual([
      ["Auditors", ["Ada"]],
      ["Owners", []],
      ["Board", []],
    ]);
  });

  it("lists every group with its members through one include", async () => {
    const h = withAuditors();
    seedUser(h, { Id: 8, Title: "Grace", LoginName: "grace" });
    seedMembership(h, 4, 8);

    const all = await h.identity.groups.allWithMembers();

    expect(all.map((m) => m.group.Title)).toEqual(["Auditors", "Owners"]);
    expect(all.map((m) => m.members.map((u) => u.Title))).toEqual([
      ["Ada"],
      ["Grace"],
    ]);
  });

  it("gives a group with no members an empty array rather than omitting it", async () => {
    const h = build();
    seedGroup(h, { Id: 9, Title: "Empty" });

    const all = await h.identity.groups.allWithMembers();

    expect(all).toHaveLength(1);
    expect(all[0]!.group.Title).toBe("Empty");
    expect(all[0]!.members).toEqual([]);
  });

  it("creates a group and returns it, without waiting for a save", async () => {
    const h = build();

    const created = await h.identity.groups.create("New Auditors");

    expect(created.Title).toBe("New Auditors");
    expect(created.Id).toBeGreaterThan(0);
    // Immediate, unlike every staged mutation: the caller needs the new id.
    expect(h.ids.calls).toContain("createGroup:New Auditors");
    expect(h.identity.hasChanges).toBe(false);
  });

  it("carries a description through when one is given", async () => {
    const h = build();

    await h.identity.groups.create("Described", {
      description: "why it exists",
    });

    expect(h.ids.calls).toContain("createGroup:Described");
  });

  it("rejects a duplicate title rather than returning the existing group", async () => {
    const h = build();
    seedGroup(h, { Id: 3, Title: "Auditors" });

    await expect(h.identity.groups.create("Auditors")).rejects.toThrow(
      /Auditors/,
    );
  });

  it("returns the associated groups the provider names, in one group read", async () => {
    const h = build();
    h.ids.seedAssociatedGroups({
      owners: { Id: 3, Title: "Site Owners" },
      members: { Id: 4, Title: "Site Members" },
      visitors: { Id: 5, Title: "Site Visitors" },
    });
    const reads: (readonly number[])[] = [];
    const byIds = h.sp.getItemsByIdsAsync.bind(h.sp);
    h.sp.getItemsByIdsAsync = (source, ids, fields, opts) => {
      reads.push(ids);
      return byIds(source, ids, fields, opts);
    };

    const associated = await h.identity.groups.associated();

    expect(reads).toEqual([[3, 4, 5]]);

    expect(associated.owners?.Id).toBe(3);
    expect(associated.owners?.Title).toBe("Site Owners");
    expect(associated.members?.Title).toBe("Site Members");
    expect(associated.visitors?.Title).toBe("Site Visitors");
  });

  it("lets one group serve as two of them, reading its id once", async () => {
    const h = build();
    h.ids.seedAssociatedGroups({
      owners: { Id: 3, Title: "Site Admins" },
      members: { Id: 3, Title: "Site Admins" },
      visitors: null,
    });
    const reads: (readonly number[])[] = [];
    const byIds = h.sp.getItemsByIdsAsync.bind(h.sp);
    h.sp.getItemsByIdsAsync = (source, ids, fields, opts) => {
      reads.push(ids);
      return byIds(source, ids, fields, opts);
    };

    const associated = await h.identity.groups.associated();

    expect(reads).toEqual([[3]]);
    expect(associated.owners?.Title).toBe("Site Admins");
    expect(associated.members?.Title).toBe("Site Admins");
  });

  it("says how to seed the fake when its associated groups were not", async () => {
    const h = build();

    await expect(h.identity.groups.associated()).rejects.toThrow(
      /seedAssociatedGroups/,
    );
  });

  it("reports a group there is none of as null, without disturbing the others", async () => {
    const h = build();
    h.ids.seedAssociatedGroups({
      owners: { Id: 3, Title: "Site Owners" },
      members: { Id: 4, Title: "Site Members" },
      visitors: null,
    });

    const associated = await h.identity.groups.associated();

    expect(associated.owners?.Title).toBe("Site Owners");
    expect(associated.members?.Title).toBe("Site Members");
    // A site can genuinely lack one; that is a fact to report, not an error.
    expect(associated.visitors).toBeNull();
  });

  it("returns all nulls, reading no groups, when there are none", async () => {
    const h = build();
    h.ids.seedAssociatedGroups({
      owners: null,
      members: null,
      visitors: null,
    });
    h.sp.getItemsByIdsAsync = () => Promise.reject(new Error("read"));

    const associated = await h.identity.groups.associated();

    expect(associated).toEqual({ owners: null, members: null, visitors: null });
  });
});

describe("GroupManager — owner and membership flag come from siteGroups", () => {
  it("groupsFor carries OwnerId and CanCurrentUserViewMembership", async () => {
    const h = build();
    seedUser(h, { Id: 7, Title: "Ada", LoginName: "ada" });
    seedGroup(h, { Id: 3, Title: "Auditors", OwnerId: 7 });
    seedGroup(h, {
      Id: 5,
      Title: "Board",
      OwnerId: 5,
      CanCurrentUserViewMembership: false,
    });
    seedMembership(h, 3, 7);
    seedMembership(h, 5, 7);

    const groups = await h.identity.groups.groupsFor(7);

    expect(
      groups.map((g) => [g.Id, g.OwnerId, g.CanCurrentUserViewMembership]),
    ).toEqual([
      [3, 7, true],
      [5, 5, false],
    ]);
    expect(groups[0]).toBeInstanceOf(SiteGroup);
  });

  it("groupsFor keeps a group the siteGroups read did not return, as the provider gave it", async () => {
    const h = build();
    seedUser(h, { Id: 7, Title: "Ada", LoginName: "ada" });
    seedGroup(h, { Id: 3, Title: "Auditors" });
    h.ids.seedGroup({ Id: 9, Title: "Just Deleted" }); // identity's side only
    seedMembership(h, 3, 7);
    h.ids.seedMembership(9, 7);

    const groups = await h.identity.groups.groupsFor(7);

    expect(groups.map((g) => g.Title)).toEqual(["Auditors", "Just Deleted"]);
    expect(groups[1]!.CanCurrentUserViewMembership).toBeUndefined();
    expect(groups[1]!.PrincipalType).toBe(8);
  });

  it("groupsFor reads its groups by id in one call", async () => {
    const h = build();
    seedUser(h, { Id: 7, Title: "Ada", LoginName: "ada" });
    for (let id = 100; id < 220; id++) {
      seedGroup(h, { Id: id, Title: `g${id}`, OwnerId: 7 });
      seedMembership(h, id, 7);
    }
    const reads: number[] = [];
    const byIds = h.sp.getItemsByIdsAsync.bind(h.sp);
    h.sp.getItemsByIdsAsync = (source, ids, fields, opts) => {
      reads.push(ids.length);
      return byIds(source, ids, fields, opts);
    };
    h.sp.getItemsPagedAsync = () => Promise.reject(new Error("paged read"));

    const groups = await h.identity.groups.groupsFor(7);

    expect(reads).toEqual([120]);
    expect(groups.every((g) => g.OwnerId === 7)).toBe(true);
    expect(groups).toHaveLength(120);
  });

  it("isMember answers from the user's groups alone, without reading siteGroups", async () => {
    const h = withAuditors();
    const fail = () => Promise.reject(new Error("siteGroups read"));
    h.sp.getItemsPagedAsync = fail;
    h.sp.getItemsByIdsAsync = fail;

    expect(await h.identity.groups.isMember(3, 7)).toBe(true);
    expect(await h.identity.groups.isMember(4, 7)).toBe(false);
  });

  it("associated carries the membership flag on the groups the web has", async () => {
    const h = build();
    seedGroup(h, { Id: 3, Title: "Site Owners", OwnerId: 3 });
    h.ids.seedAssociatedGroups({
      owners: { Id: 3, Title: "Site Owners" },
      members: null,
      visitors: null,
    });

    const associated = await h.identity.groups.associated();

    expect(associated.owners?.OwnerId).toBe(3);
    expect(associated.owners?.CanCurrentUserViewMembership).toBe(true);
    expect(associated.members).toBeNull();
  });

  it("create returns the created group even when the follow-up read fails", async () => {
    const h = build();
    h.sp.getItemsPagedAsync = () => Promise.reject(new Error("transient"));
    h.sp.getItemsByIdsAsync = () => Promise.reject(new Error("transient"));

    const created = await h.identity.groups.create("New Auditors");

    expect(created.Title).toBe("New Auditors");
    expect(created.PrincipalType).toBe(8);
    expect(h.ids.calls).toContain("createGroup:New Auditors");
  });
});

describe("GroupManager owners", () => {
  it("create with an owner sets it before returning", async () => {
    const h = build();
    seedGroup(h, { Id: 4, Title: "Owners" });

    const created = await h.identity.groups.create("X", { owner: "Owners" });

    expect(created.Title).toBe("X");
    expect(h.ids.calls.slice(-2)).toEqual([
      "createGroup:X",
      `setGroupOwner:${created.Id}:4`,
    ]);
    expect(created.OwnerId).toBe(4);
  });

  it("create without an owner leaves the creator owning it", async () => {
    const h = build();
    await h.identity.groups.create("X");
    expect(h.ids.calls.some((c) => c.startsWith("setGroupOwner"))).toBe(false);
  });

  it("an owner failure after the group exists rejects with the group, not as uncreated", async () => {
    const h = build();
    seedGroup(h, { Id: 4, Title: "Owners" });
    h.ids.failNext("setGroupOwner", new Error("owner refused"));

    const err = await h.identity.groups
      .create("X", { owner: 4 })
      .catch((e: unknown) => e);

    expect(err).toBeInstanceOf(GroupOwnerNotSetException);
    const e = err as GroupOwnerNotSetException;
    expect(e.group.Title).toBe("X");
    expect((e.cause as Error).message).toBe("owner refused");
    // The group exists: setOwner can finish the job, and create would clash.
    await h.identity.groups.setOwner(e.group, 4);
    expect(h.ids.calls).toContain(`setGroupOwner:${e.group.Id}:4`);
    await expect(h.identity.groups.create("X")).rejects.toThrow(/X/);
  });

  it("a bad owner ref fails before anything is created", async () => {
    const h = build();

    const err = await h.identity.groups
      .create("X", { owner: "No Such Group" })
      .catch((e: unknown) => e);

    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(GroupOwnerNotSetException);
    expect(h.ids.calls.some((c) => c.startsWith("createGroup"))).toBe(false);
  });

  it("setOwner calls the provider once, immediately", async () => {
    const h = build();
    seedGroup(h, { Id: 3, Title: "Auditors" });
    await h.identity.groups.setOwner("Auditors", 7);
    expect(h.ids.calls.filter((c) => c.startsWith("setGroupOwner"))).toEqual([
      "setGroupOwner:3:7",
    ]);
    expect(h.identity.hasChanges).toBe(false);
  });
});
