import { describe, it, expect } from "vitest";
import { DbContext } from "../../../src/DbContext.js";
import { initSpeelDbContext } from "../../../src/initSpeelDbContext.js";
import { InvalidOperationException } from "../../../src/errors.js";
import {
  Entity,
  ManyToOne,
  Principal,
  SiteGroup,
  SiteGroupMember,
  SiteUser,
  SpeelEntity,
  TextField,
} from "../../../src/index.js";
import { FakeStorageProvider } from "../fakes/FakeStorageProvider.js";

@Entity({ list: "Teams" })
class Team extends SpeelEntity {
  @TextField() public Title?: string = undefined;
  @ManyToOne(() => SiteGroup, { foreignKey: "AccessGroupId" })
  public AccessGroup?: SiteGroup = undefined;
  public AccessGroupId?: number = undefined;
}

class Ctx extends DbContext {
  teams = this.set(Team);
  siteUsers = this.set(SiteUser);
  siteGroups = this.set(SiteGroup);
  siteGroupMembers = this.set(SiteGroupMember);
}

function build() {
  const fake = new FakeStorageProvider();
  for (const [Id, Title] of [
    [6, "Ada"],
    [9, "Grace"],
  ] as const) {
    fake.seedPrincipal({
      Id,
      Title,
      LoginName: `i:0#.f|m|${Title}`,
      PrincipalType: 1,
    });
  }
  const group = (Id: number, Title: string, visible = true) =>
    fake.seedPrincipal({
      Id,
      Title,
      LoginName: Title,
      PrincipalType: 8,
      OwnerId: 13,
      CanCurrentUserViewMembership: visible,
    });
  group(12, "Auditors");
  group(13, "Owners");
  group(14, "Empty");
  group(15, "Hidden", false);
  fake.seedGroupMember(12, 6);
  fake.seedGroupMember(12, 9);
  fake.seedGroupMember(13, 6);
  fake.seedGroupMember(15, 9);
  fake.seedRow(
    { kind: "title", value: "Teams" },
    { Title: "Audit", AccessGroupId: 12 },
  );
  return { fake, ctx: initSpeelDbContext(Ctx, (b) => b.useProvider(fake)) };
}

const byId = (groups: SiteGroup[], id: number) =>
  groups.find((g) => g.Id === id)!;
const titles = (g: SiteGroup) => (g.Members ?? []).map((m) => m.User?.Title);

describe("SiteGroup.Members through the include tree", () => {
  it("include(Members).thenInclude(User) loads each group's users", async () => {
    const { ctx } = build();
    const groups = await ctx.siteGroups
      .include((g) => g.Members)
      .thenInclude((m) => m.User)
      .toArrayAsync();
    expect(titles(byId(groups, 12))).toEqual(["Ada", "Grace"]);
    expect(byId(groups, 12).Members![0]).toBeInstanceOf(SiteGroupMember);
    expect(byId(groups, 12).Members![0]!.User).toBeInstanceOf(SiteUser);
  });

  it("a group with no members gets [] — by include, and by an explicit load that marks it loaded", async () => {
    const { ctx } = build();
    const groups = await ctx.siteGroups
      .include((g) => g.Members)
      .toArrayAsync();
    expect(byId(groups, 14).Members).toEqual([]);

    const fresh = build().ctx;
    const empty = (await fresh.siteGroups.findAsync(14))!;
    const entry = fresh.entry(empty).collection((g) => g.Members);
    await entry.loadAsync();
    expect(empty.Members).toEqual([]);
    expect(entry.isLoaded).toBe(true);
  });

  it("a hidden group gets [] beside loaded visible groups, and its flag reads false", async () => {
    const { ctx } = build();
    const groups = await ctx.siteGroups
      .include((g) => g.Members)
      .thenInclude((m) => m.User)
      .toArrayAsync();
    expect(byId(groups, 15).Members).toEqual([]);
    expect(byId(groups, 15).CanCurrentUserViewMembership).toBe(false);
    expect(titles(byId(groups, 13))).toEqual(["Ada"]);
  });

  it("shares one SiteUser instance across two groups' membership rows", async () => {
    const { ctx } = build();
    const groups = await ctx.siteGroups
      .include((g) => g.Members)
      .thenInclude((m) => m.User)
      .toArrayAsync();
    const in12 = byId(groups, 12).Members!.find((m) => m.UserId === 6)!;
    const in13 = byId(groups, 13).Members!.find((m) => m.UserId === 6)!;
    expect(in12).not.toBe(in13);
    expect(in12.User).toBe(in13.User);
  });

  it("loads members from a list row's group column", async () => {
    const { ctx } = build();
    const [team] = await ctx.teams
      .include((t) => t.AccessGroup)
      .thenInclude((g) => g.Members)
      .thenInclude((m) => m.User)
      .toArrayAsync();
    expect(titles(team!.AccessGroup!)).toEqual(["Ada", "Grace"]);
  });

  it("explicit loading: entry(g).collection(Members).loadAsync()", async () => {
    const { ctx } = build();
    const g = (await ctx.siteGroups.findAsync(12))!;
    await ctx
      .entry(g)
      .collection((x) => x.Members)
      .loadAsync();
    expect(g.Members!.map((m) => m.UserId)).toEqual([6, 9]);
  });

  it("include(Owner) resolves a group owner through principals, PrincipalType 8", async () => {
    const { ctx } = build();
    const g = (await ctx.siteGroups
      .where((b) => b.Id.eq(12))
      .include((x) => x.Owner)
      .firstOrDefaultAsync())!;
    expect(g.Owner).toBeInstanceOf(Principal);
    expect(g.Owner!.Id).toBe(13);
    expect(g.Owner!.PrincipalType).toBe(8);
  });

  it("siteGroupMembers is read-only through the entity API", () => {
    const { ctx } = build();
    expect(() => ctx.siteGroupMembers.add(new SiteGroupMember())).toThrow(
      InvalidOperationException,
    );
  });
});
