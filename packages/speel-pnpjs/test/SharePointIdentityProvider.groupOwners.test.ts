import { describe, it, expect } from "vitest";
import { SharePointIdentityProvider } from "../src/identity/SharePointIdentityProvider.js";

// Every SiteGroup record identity hands back carries OwnerId and the membership flag,
// however it was read: groupsFor, associated and create get them from one batched
// `siteGroups.getById(n)?$select=Id,CanCurrentUserViewMembership,Owner/Id&$expand=Owner`
// read — the shape verified live — not from expanding Owner inside their own calls.
function makeSp() {
  const ownerReads: { id: number; select: string[]; expand: string[] }[] = [];
  const batches = { count: 0 };
  const groupById = (id: number) => {
    const state = { id, select: [] as string[], expand: [] as string[] };
    const q: any = async () => {
      ownerReads.push(state);
      return {
        Id: id,
        CanCurrentUserViewMembership: id !== 5,
        Owner: { Id: 13 },
      };
    };
    q.select = (...f: string[]) => ((state.select = f), q);
    q.expand = (...f: string[]) => ((state.expand = f), q);
    return q;
  };
  const web = {
    siteGroups: {
      getById: groupById,
      add: async (info: { Title: string }) => ({ Id: 4, Title: info.Title }),
    },
    getUserById: () => ({
      groups: async () => [
        { Id: 3, Title: "Auditors" },
        { Id: 5, Title: "Hidden" },
      ],
    }),
    expand: () => async () => ({
      AssociatedOwnerGroup: { Id: 3, Title: "Auditors" },
      AssociatedMemberGroup: null,
    }),
  };
  const sp: any = {
    web,
    batched: () => {
      batches.count += 1;
      return [{ web }, async () => {}];
    },
  };
  return { provider: new SharePointIdentityProvider(sp), ownerReads, batches };
}

describe("SharePointIdentityProvider — group records carry OwnerId and the membership flag", () => {
  it("getUserGroupsAsync: one batched owner read for all the user's groups", async () => {
    const { provider, ownerReads, batches } = makeSp();
    expect(await provider.getUserGroupsAsync(7)).toEqual([
      {
        Id: 3,
        Title: "Auditors",
        OwnerId: 13,
        CanCurrentUserViewMembership: true,
      },
      {
        Id: 5,
        Title: "Hidden",
        OwnerId: 13,
        CanCurrentUserViewMembership: false,
      },
    ]);
    expect(batches.count).toBe(1);
    expect(ownerReads[0]).toEqual({
      id: 3,
      select: ["Id", "CanCurrentUserViewMembership", "Owner/Id"],
      expand: ["Owner"],
    });
  });

  it("getAssociatedGroupsAsync: the groups the web has carry them; a missing one stays null", async () => {
    const { provider } = makeSp();
    const g = await provider.getAssociatedGroupsAsync();
    expect(g.owners).toEqual({
      Id: 3,
      Title: "Auditors",
      OwnerId: 13,
      CanCurrentUserViewMembership: true,
    });
    expect(g.members).toBeNull();
    expect(g.visitors).toBeNull();
  });

  it("createGroupAsync: the new group's record carries them", async () => {
    const { provider } = makeSp();
    expect(await provider.createGroupAsync("New")).toEqual({
      Id: 4,
      Title: "New",
      OwnerId: 13,
      CanCurrentUserViewMembership: true,
    });
  });

  it("no groups, no owner read", async () => {
    const { provider, batches } = makeSp();
    (provider as any).sp.web.getUserById = () => ({ groups: async () => [] });
    expect(await provider.getUserGroupsAsync(7)).toEqual([]);
    expect(batches.count).toBe(0);
  });
});
