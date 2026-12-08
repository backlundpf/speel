import { describe, it, expect } from "vitest";
import { QueryTranslationException, type IGetItemsOptions } from "@speel/core";
import { SharePointProvider } from "../src/SharePointProvider.js";
import { fakePrincipalSp, type IFakePrincipalData } from "./fakePrincipalSp.js";

const members = { kind: "provider" as const, key: "siteGroupMembers" };
const principals = { kind: "provider" as const, key: "principals" };
const siteUsers = { kind: "provider" as const, key: "siteUsers" };
const siteGroups = { kind: "provider" as const, key: "siteGroups" };
const ROW = ["Id", "GroupId", "UserId"];
const PACK = 2 ** 26;

const eq = (column: string, value: unknown): IGetItemsOptions => ({
  filter: { kind: "compare", column, op: "eq", value },
});
const inIds = (values: number[]): IGetItemsOptions => ({
  filter: { kind: "in", column: "GroupId", values, negate: false },
});

function make(extra: Partial<IFakePrincipalData> = {}) {
  const { sp, queries, batches } = fakePrincipalSp({
    uil: [],
    siteUsers: [],
    siteGroups: [
      { Id: 12, Title: "Auditors", LoginName: "Auditors", Owner: { Id: 13 } },
      { Id: 13, Title: "Owners", LoginName: "Owners", Owner: { Id: 13 } },
    ],
    groupUsers: { 12: [{ Id: 9 }, { Id: 6 }], 13: [{ Id: 6 }] },
    ...extra,
  });
  return { provider: new SharePointProvider(sp as never), queries, batches };
}

const read = (p: SharePointProvider, options?: IGetItemsOptions) =>
  p.getItemsPagedAsync(members, ROW, 100, undefined, options);

describe("SharePointProvider — the siteGroupMembers source", () => {
  it("refuses an expand or a skip rather than ignore it, paged and batched", async () => {
    const { provider, queries } = make();
    for (const extra of [
      { expand: [{ navColumn: "User", selectFields: ["Id"] }] },
      { skip: 1 },
    ]) {
      const options = { ...eq("GroupId", 12), ...extra };
      await expect(read(provider, options)).rejects.toThrow(/GroupId/);
      await expect(
        provider.executeReadBatchAsync([
          {
            kind: "items",
            source: members,
            fields: ROW,
            pageSize: 100,
            options,
            clientToken: "m",
          },
        ]),
      ).rejects.toThrow(/GroupId/);
    }
    expect(queries).toEqual([]);
  });

  it("reads each group's users in one batch, select Id only", async () => {
    const { provider, queries, batches } = make();
    const page = await read(provider, inIds([12, 13]));
    expect(page.nextCursor).toBeNull();
    expect(page.items).toEqual([
      { Id: 12 * PACK + 9, GroupId: 12, UserId: 9 },
      { Id: 12 * PACK + 6, GroupId: 12, UserId: 6 },
      { Id: 13 * PACK + 6, GroupId: 13, UserId: 6 },
    ]);
    const userReads = queries.filter((q) => q.path === "siteGroupUsers");
    expect(userReads.map((q) => [q.id, q.select])).toEqual([
      [12, ["Id"]],
      [13, ["Id"]],
    ]);
    expect(batches.count).toBe(1);
  });

  it("a 403 entry yields no rows for that group; the others load", async () => {
    const { provider } = make({ groupUserErrors: { 12: 403 } });
    const page = await read(provider, inIds([12, 13]));
    expect(page.items.map((r) => r.GroupId)).toEqual([13]);
  });

  it("a 404 entry (not a group) yields no rows", async () => {
    const { provider } = make();
    expect(
      (await read(provider, inIds([12, 999]))).items.map((r) => r.GroupId),
    ).toEqual([12, 12]);
  });

  it("any other entry error fails the read", async () => {
    const { provider } = make({ groupUserErrors: { 12: 500 } });
    await expect(read(provider, inIds([12, 13]))).rejects.toMatchObject({
      status: 500,
    });
  });

  it("chunks 101 groups into two batches and answers every group", async () => {
    const groups = Array.from({ length: 101 }, (_, i) => ({
      Id: i + 1,
      Title: `g${i + 1}`,
      LoginName: `g${i + 1}`,
    }));
    const groupUsers = Object.fromEntries(
      groups.map((g) => [g.Id, [{ Id: 500 }]]),
    );
    const { provider, batches } = make({ siteGroups: groups, groupUsers });
    const page = await read(provider, inIds(groups.map((g) => g.Id)));
    expect(page.items).toHaveLength(101);
    expect(batches.count).toBe(2);
  });

  it("countAsync agrees with the drained rows", async () => {
    const { provider } = make();
    expect(await provider.countAsync(members, inIds([12, 13]))).toBe(3);
  });

  it("executeReadBatchAsync serves an items op on siteGroupMembers under its clientToken", async () => {
    const { provider } = make({ groupUserErrors: { 13: 403 } });
    const [res] = await provider.executeReadBatchAsync([
      {
        kind: "items",
        source: members,
        fields: ROW,
        pageSize: 100,
        options: inIds([12, 13]),
        clientToken: "m",
      },
    ]);
    expect(res!.clientToken).toBe("m");
    expect(res!.items.map((r) => r.UserId)).toEqual([9, 6]);
  });

  it("refuses a UserId filter, no filter, and by-ids reads", async () => {
    const { provider } = make();
    await expect(read(provider, eq("UserId", 6))).rejects.toThrow(
      QueryTranslationException,
    );
    await expect(read(provider)).rejects.toThrow(/siteGroupMembers.*GroupId/);
    await expect(
      provider.getItemsByIdsAsync(members, [12 * PACK + 6], ROW),
    ).rejects.toThrow(/siteGroupMembers.*GroupId/);
  });

  it("an id at 2**26 throws naming the id", async () => {
    const { provider } = make({ groupUsers: { 12: [{ Id: PACK }] } });
    await expect(read(provider, eq("GroupId", 12))).rejects.toThrow(/67108864/);
  });
});

describe("SharePointProvider — siteGroups' owner and membership flag", () => {
  it("siteGroups selects Owner/Id with expand Owner when OwnerId is asked, and maps it to OwnerId", async () => {
    const { provider, queries } = make();
    const [g] = await provider.getItemsByIdsAsync(
      siteGroups,
      [12],
      ["Id", "Title", "OwnerId"],
    );
    expect(g).toEqual({ Id: 12, Title: "Auditors", OwnerId: 13 });
    expect(queries[0]!.select).toContain("Owner/Id");
    expect(queries[0]!.expand).toEqual(["Owner"]);

    const page = await provider.getItemsPagedAsync(
      siteGroups,
      ["Id", "OwnerId"],
      10,
    );
    expect(page.items.map((r) => r.OwnerId)).toEqual([13, 13]);
  });

  it("a siteGroups read that does not ask for OwnerId expands nothing", async () => {
    const { provider, queries } = make();
    await provider.getItemsByIdsAsync(siteGroups, [12], ["Id", "Title"]);
    expect(queries[0]!.expand).toBeUndefined();
  });

  it("siteGroups maps CanCurrentUserViewMembership; principals and siteUsers drop both new columns", async () => {
    const { provider, queries } = make({
      siteGroups: [{ Id: 12, Title: "A", CanCurrentUserViewMembership: false }],
      siteUsers: [{ Id: 6, Title: "Ada", PrincipalType: 1 }],
      uil: [{ Id: 6, Title: "Ada", ContentTypeId: "0x010A00" }],
    });
    const cols = ["Id", "OwnerId", "CanCurrentUserViewMembership"];
    const [g] = await provider.getItemsByIdsAsync(siteGroups, [12], cols);
    expect(g!.CanCurrentUserViewMembership).toBe(false);
    for (const source of [principals, siteUsers]) {
      queries.length = 0;
      const [r] = await provider.getItemsByIdsAsync(source, [6], cols);
      expect(r).toEqual({ Id: 6 });
      expect(queries[0]!.select).toEqual(["Id"]);
    }
  });

  it("OwnerId cannot be filtered or ordered on", async () => {
    const { provider } = make();
    await expect(
      provider.getItemsPagedAsync(
        siteGroups,
        ["Id"],
        10,
        undefined,
        eq("OwnerId", 13),
      ),
    ).rejects.toThrow(/OwnerId/);
    await expect(
      provider.getItemsPagedAsync(siteGroups, ["Id"], 10, undefined, {
        orderBy: [{ column: "OwnerId", direction: "asc" }],
      }),
    ).rejects.toThrow(/OwnerId/);
  });
});
