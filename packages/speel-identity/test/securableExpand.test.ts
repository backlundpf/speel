import { describe, it, expect, vi } from "vitest";
import { FakeStorageProvider } from "@speel/core/testing";
import {
  InvalidOperationException,
  Principal,
  SpeelEntity,
  type ModelBuilder,
} from "@speel/core";
import { IdentityDbContext } from "../src/IdentityDbContext.js";
import { diffSecurable, planOperations } from "../src/Permissions/reconcile.js";

const CONTRACTS = { kind: "title", value: "Contracts" } as const;

class Contract extends SpeelEntity {
  Title?: string;
}

/** Extending IdentityDbContext is the whole opt-in — no explicit registration here. */
class Ctx extends IdentityDbContext {
  contracts = this.set(Contract);
  protected override onModelCreating(mb: ModelBuilder): void {
    super.onModelCreating(mb);
    mb.entity(Contract, (b) => {
      b.toList("Contracts");
      b.property((e) => e.Title).isText();
    });
  }
}

/** What a storage provider answers the expand with, as plain data off a cache or the wire. */
const PAYLOAD = {
  HasUniqueRoleAssignments: true,
  RoleAssignments: [
    {
      member: { Id: 7, Title: "Ada", PrincipalType: 1 },
      roles: ["Contribute"],
    },
    {
      member: { Id: 3, Title: "Auditors", PrincipalType: 8 },
      roles: ["Read", "Limited Access"],
    },
  ],
};

function build(): { ctx: Ctx; provider: FakeStorageProvider } {
  const provider = new FakeStorageProvider();
  const ctx = new Ctx({ provider });
  provider.seedRow(CONTRACTS, { Title: "C" });
  return { ctx, provider };
}

describe("the securable snapshot expand", () => {
  it("loads the assignments and the unique flag from one provider source, in one read", async () => {
    const { ctx, provider } = build();
    provider.seedExpandPayload(CONTRACTS, 1, "RoleAssignments", PAYLOAD);
    const read = vi.spyOn(provider, "getItemsPagedAsync");

    const [row] = await ctx.contracts
      .expand((x) => x.RoleAssignments)
      .toArrayAsync();

    expect(read).toHaveBeenCalledTimes(1);
    expect(read.mock.calls[0]![4]!.expand).toEqual([
      {
        navColumn: "RoleAssignments",
        selectFields: [],
        source: { kind: "provider", key: "roleAssignments" },
      },
    ]);
    // Typed access with no casts — the module augmentation is what compiles this.
    expect(row!.HasUniqueRoleAssignments).toBe(true);
    expect(row!.RoleAssignments).toEqual(PAYLOAD.RoleAssignments);
    expect(row!.RoleAssignments![0]!.member).toBeInstanceOf(Principal);
  });

  it("leaves both members untouched when the expand is not requested", async () => {
    const { ctx, provider } = build();
    provider.seedExpandPayload(CONTRACTS, 1, "RoleAssignments", PAYLOAD);
    const [row] = await ctx.contracts.toArrayAsync();
    expect(row!.RoleAssignments).toBeUndefined();
    expect(row!.HasUniqueRoleAssignments).toBeUndefined();
  });

  it("reads a row the provider answers nothing for as inheriting, with no assignments", async () => {
    const { ctx } = build();
    const [row] = await ctx.contracts
      .expand((x) => x.RoleAssignments)
      .toArrayAsync();
    expect(row!.HasUniqueRoleAssignments).toBe(false);
    expect(row!.RoleAssignments).toEqual([]);
  });

  it("reads an answered row with no assignments as holding nothing", async () => {
    const { ctx, provider } = build();
    provider.seedExpandPayload(CONTRACTS, 1, "RoleAssignments", {
      HasUniqueRoleAssignments: true,
      RoleAssignments: [],
    });
    const [row] = await ctx.contracts
      .expand((x) => x.RoleAssignments)
      .toArrayAsync();
    expect(row!.HasUniqueRoleAssignments).toBe(true);
    expect(row!.RoleAssignments).toEqual([]);
  });

  it("keeps assignments the provider answered without as not loaded, so the diff refuses them", async () => {
    const { ctx, provider } = build();
    provider.seedExpandPayload(CONTRACTS, 1, "RoleAssignments", PAYLOAD);
    await ctx.contracts.expand((x) => x.RoleAssignments).toArrayAsync();
    provider.seedExpandPayload(CONTRACTS, 1, "RoleAssignments", {
      HasUniqueRoleAssignments: true,
    });

    // The same tracked entity: what an earlier read loaded must not stand in for this one.
    const [row] = await ctx.contracts
      .expand((x) => x.RoleAssignments)
      .toArrayAsync();

    expect(row!.RoleAssignments).toBeUndefined();
    expect(() =>
      diffSecurable(
        row!,
        { inherits: false, assignments: [] },
        { ignoreRoles: [] },
      ),
    ).toThrow(InvalidOperationException);
  });

  it("keeps a unique flag the provider answered without as not loaded, so the diff refuses it", async () => {
    const { ctx, provider } = build();
    provider.seedExpandPayload(CONTRACTS, 1, "RoleAssignments", PAYLOAD);
    await ctx.contracts.expand((x) => x.RoleAssignments).toArrayAsync();
    provider.seedExpandPayload(CONTRACTS, 1, "RoleAssignments", {
      RoleAssignments: PAYLOAD.RoleAssignments,
    });

    const [row] = await ctx.contracts
      .expand((x) => x.RoleAssignments)
      .toArrayAsync();

    expect(row!.RoleAssignments).toHaveLength(2);
    expect(row!.HasUniqueRoleAssignments).toBeUndefined();
    const inherit = { inherits: true, assignments: [] };
    expect(() => diffSecurable(row!, inherit, { ignoreRoles: [] })).toThrow(
      InvalidOperationException,
    );
    expect(() => planOperations(row!, inherit, { ignoreRoles: [] })).toThrow(
      InvalidOperationException,
    );
  });
});
