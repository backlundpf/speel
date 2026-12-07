import { describe, it, expect, beforeEach } from "vitest";
import { FakeStorageProvider } from "./FakeStorageProvider.js";
import { QueryTranslationException } from "../../../src/errors.js";
import type {
  IGetItemsOptions,
  IProviderSource,
} from "../../../src/providers/ISharePointProvider.js";

const members: IProviderSource = { kind: "provider", key: "siteGroupMembers" };
const principals: IProviderSource = { kind: "provider", key: "principals" };
const siteUsers: IProviderSource = { kind: "provider", key: "siteUsers" };
const siteGroups: IProviderSource = { kind: "provider", key: "siteGroups" };
const ROW = ["Id", "GroupId", "UserId"];
const PACK = 2 ** 26;

const eq = (column: string, value: unknown): IGetItemsOptions => ({
  filter: { kind: "compare", column, op: "eq", value },
});
const inIds = (values: number[]): IGetItemsOptions => ({
  filter: { kind: "in", column: "GroupId", values, negate: false },
});

let p: FakeStorageProvider;
beforeEach(() => {
  p = new FakeStorageProvider();
  for (const [Id, Title] of [
    [6, "Ada"],
    [9, "Grace"],
  ] as const) {
    p.seedPrincipal({
      Id,
      Title,
      LoginName: `i:0#.f|m|${Title}`,
      PrincipalType: 1,
    });
  }
  p.seedPrincipal({
    Id: 12,
    Title: "Auditors",
    LoginName: "Auditors",
    PrincipalType: 8,
    OwnerId: 13,
    CanCurrentUserViewMembership: true,
  });
  p.seedPrincipal({
    Id: 13,
    Title: "Owners",
    LoginName: "Owners",
    PrincipalType: 8,
    OwnerId: 13,
    CanCurrentUserViewMembership: false,
  });
  p.seedGroupMember(12, 9);
  p.seedGroupMember(12, 6);
  p.seedGroupMember(13, 6);
});

const read = async (options?: IGetItemsOptions) =>
  (await p.getItemsPagedAsync(members, ROW, 100, undefined, options)).items;

describe("FakeStorageProvider — the siteGroupMembers source", () => {
  it("GroupId eq answers that group's members with GroupId and UserId", async () => {
    const page = await p.getItemsPagedAsync(
      members,
      ROW,
      100,
      undefined,
      eq("GroupId", 12),
    );
    expect(page.items).toEqual([
      { Id: 12 * PACK + 6, GroupId: 12, UserId: 6 },
      { Id: 12 * PACK + 9, GroupId: 12, UserId: 9 },
    ]);
    expect(page.nextCursor).toBeNull();
  });

  it("GroupId in answers per group; a non-group id yields nothing", async () => {
    p.seedPrincipal({
      Id: 14,
      Title: "Open",
      LoginName: "Open",
      PrincipalType: 8,
    });
    p.seedGroupMember(14, 9);
    expect(
      (await read(inIds([14, 12, 999]))).map((r) => [r.GroupId, r.UserId]),
    ).toEqual([
      [12, 6],
      [12, 9],
      [14, 9],
    ]);
    expect(
      (
        await read({
          filter: {
            kind: "or",
            children: [eq("GroupId", 12).filter!, eq("GroupId", 14).filter!],
          },
        })
      ).length,
    ).toBe(3);
  });

  it("a group whose membership is hidden yields no rows, others unaffected", async () => {
    expect(await read(eq("GroupId", 13))).toEqual([]);
    expect((await read(inIds([12, 13]))).map((r) => r.GroupId)).toEqual([
      12, 12,
    ]);
    expect(await p.countAsync(members, inIds([12, 13]))).toBe(2);
  });

  it("refuses no filter, a UserId filter, and orderBy — naming siteGroupMembers and GroupId", async () => {
    for (const options of [
      undefined,
      eq("UserId", 6),
      {
        ...eq("GroupId", 12),
        orderBy: [{ column: "UserId", direction: "asc" as const }],
      },
    ]) {
      const err = await read(options).catch((e: unknown) => e as Error);
      expect(err).toBeInstanceOf(Error);
      expect((err as Error).message).toMatch(/siteGroupMembers/);
      expect((err as Error).message).toMatch(/GroupId/);
    }
    await expect(read(eq("UserId", 6))).rejects.toThrow(
      QueryTranslationException,
    );
  });

  it("by-ids on siteGroupMembers throws", async () => {
    await expect(
      p.getItemsByIdsAsync(members, [12 * PACK + 6], ROW),
    ).rejects.toThrow(/siteGroupMembers.*GroupId/);
  });

  it("siteGroups projects OwnerId and CanCurrentUserViewMembership; principals and siteUsers omit them", async () => {
    const cols = ["Id", "OwnerId", "CanCurrentUserViewMembership"];
    expect((await p.getItemsByIdsAsync(siteGroups, [13], cols))[0]).toEqual({
      Id: 13,
      OwnerId: 13,
      CanCurrentUserViewMembership: false,
    });
    expect((await p.getItemsByIdsAsync(principals, [13], cols))[0]).toEqual({
      Id: 13,
    });
    p.seedPrincipal({
      Id: 20,
      Title: "Sec",
      LoginName: "c:0-.f|x",
      PrincipalType: 4,
      OwnerId: 1,
      CanCurrentUserViewMembership: true,
    });
    expect((await p.getItemsByIdsAsync(siteUsers, [20], cols))[0]).toEqual({
      Id: 20,
    });
  });

  it("siteGroups refuses a filter or orderBy on OwnerId", async () => {
    await expect(
      p.getItemsPagedAsync(
        siteGroups,
        ["Id"],
        10,
        undefined,
        eq("OwnerId", 13),
      ),
    ).rejects.toThrow(/OwnerId/);
    await expect(
      p.getItemsPagedAsync(siteGroups, ["Id"], 10, undefined, {
        orderBy: [{ column: "OwnerId", direction: "asc" }],
      }),
    ).rejects.toThrow(/OwnerId/);
  });

  it("an id at 2**26 throws naming the id", async () => {
    p.seedPrincipal({
      Id: PACK,
      Title: "Far",
      LoginName: "far",
      PrincipalType: 1,
    });
    p.seedGroupMember(12, PACK);
    await expect(read(eq("GroupId", 12))).rejects.toThrow(/67108864/);
  });
});
