import { describe, it, expect, vi } from "vitest";
import {
  initSpeelDbContext,
  InvalidOperationException,
  SpeelEntity,
  type ModelBuilder,
} from "@speel/core";
import { FakeStorageProvider } from "@speel/core/testing";
import { IdentityDbContext } from "../src/IdentityDbContext.js";
import { initSpeelIdentity } from "../src/initSpeelIdentity.js";
import {
  applySecurable,
  applySecurables,
  diffSecurable,
  planOperations,
  type DesiredPermissions,
} from "../src/Permissions/reconcile.js";
import { FakeIdentityProvider } from "../src/testing/FakeIdentityProvider.js";
import { seedSecurable } from "../src/testing/seedSecurable.js";
import { resourceKey } from "../src/Permissions/resources.js";
import type {
  IdentityBatchOperation,
  IdentityBatchResult,
} from "../src/providers/IIdentityProvider.js";

const CONTRACTS = { kind: "title", value: "Contracts" } as const;
const CONTRIBUTE_ID = 1073741827;
const READ_ID = 1073741826;
const FULL_CONTROL_ID = 1073741829;
/** The fake's default current user. */
const CALLER_ID = 1;

class Contract extends SpeelEntity {
  Title?: string;
}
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

function build(): {
  ctx: Ctx;
  sp: FakeStorageProvider;
  ids: FakeIdentityProvider;
  identity: ReturnType<typeof initSpeelIdentity>;
} {
  const sp = new FakeStorageProvider();
  const ids = new FakeIdentityProvider();
  const ctx = initSpeelDbContext(Ctx, (b) => b.useProvider(sp));
  const identity = initSpeelIdentity(ctx, (b) => b.useProvider(ids));
  ids.seedRoleDefinition({ Id: CONTRIBUTE_ID, Name: "Contribute" });
  ids.seedRoleDefinition({ Id: READ_ID, Name: "Read" });
  ids.seedRoleDefinition({
    Id: FULL_CONTROL_ID,
    Name: "Full Control",
    Kind: "administrator",
  });
  return { ctx, sp, ids, identity };
}

/**
 * SharePoint's own behaviour around a no-copy break, which the plain fake does not model:
 * `breakRoleInheritance(false, …)` leaves the securable holding exactly ONE assignment — the
 * caller, with Full Control — and a caller who no longer holds anything on a broken securable
 * cannot change it further (403), as for a site owner whose rights came by inheritance.
 */
class SharePointLikeFake extends FakeIdentityProvider {
  /** resource key → principal id → role definition ids. Only broken securables appear. */
  readonly held = new Map<string, Map<number, Set<number>>>();
  /** Grants to these principals fail regardless, to model a part-applied securable. */
  readonly failGrantsTo = new Set<number>();
  /** Revokes of these principals fail regardless, to model a failed cleanup save. */
  readonly failRevokesTo = new Set<number>();

  constructor() {
    super();
    this.callerRoleOnBreak = "administrator";
  }

  override executeBatchAsync(
    ops: readonly IdentityBatchOperation[],
  ): Promise<readonly IdentityBatchResult[]> {
    this.batches.push(ops.length);
    return Promise.resolve(ops.map((op) => this.#one(op)));
  }

  #one(op: IdentityBatchOperation): IdentityBatchResult {
    const { clientToken } = op;
    if (op.kind === "breakInheritance") {
      if (!op.copyExisting) {
        this.held.set(
          resourceKey(op.resource),
          new Map([[CALLER_ID, new Set([FULL_CONTROL_ID])]]),
        );
      }
      return { kind: "success", clientToken };
    }
    if (op.kind !== "grant" && op.kind !== "revoke") {
      return { kind: "success", clientToken };
    }
    const held = this.held.get(resourceKey(op.resource));
    if (held !== undefined && !held.has(CALLER_ID)) {
      return { kind: "failure", clientToken, status: 403, body: "Denied" };
    }
    if (op.kind === "grant" && this.failGrantsTo.has(op.principalId)) {
      return { kind: "failure", clientToken, status: 500, body: "Boom" };
    }
    if (op.kind === "revoke" && this.failRevokesTo.has(op.principalId)) {
      return {
        kind: "failure",
        clientToken,
        status: 500,
        body: "Cleanup denied",
      };
    }
    if (held !== undefined) {
      const roles = held.get(op.principalId) ?? new Set<number>();
      if (op.kind === "grant") roles.add(op.roleDefinitionId);
      else roles.delete(op.roleDefinitionId);
      if (roles.size === 0) held.delete(op.principalId);
      else held.set(op.principalId, roles);
    }
    return { kind: "success", clientToken };
  }

  /** What a securable effectively holds now, as `principalId:roleId` strings. */
  effective(key: string): string[] {
    return [...(this.held.get(key) ?? new Map<number, Set<number>>())]
      .flatMap(([p, roles]) => [...roles].map((r) => `${p}:${r}`))
      .sort();
  }
}

function buildSharePointLike(): {
  ctx: Ctx;
  sp: FakeStorageProvider;
  ids: SharePointLikeFake;
  identity: ReturnType<typeof initSpeelIdentity>;
} {
  const sp = new FakeStorageProvider();
  const ids = new SharePointLikeFake();
  const ctx = initSpeelDbContext(Ctx, (b) => b.useProvider(sp));
  const identity = initSpeelIdentity(ctx, (b) => b.useProvider(ids));
  ids.seedRoleDefinition({ Id: CONTRIBUTE_ID, Name: "Contribute" });
  ids.seedRoleDefinition({ Id: READ_ID, Name: "Read" });
  // A localised site: the caller's automatic role is found by its kind, not its name.
  ids.seedRoleDefinition({
    Id: FULL_CONTROL_ID,
    Name: "Contrôle total",
    Kind: "administrator",
  });
  return { ctx, sp, ids, identity };
}

async function seededContract(
  sp: FakeStorageProvider,
  ctx: Ctx,
  state: Parameters<typeof seedSecurable>[3],
): Promise<Contract> {
  const id = sp.seedRow(CONTRACTS, { Title: "C" });
  seedSecurable(sp, CONTRACTS, id, state);
  const rows = await ctx.contracts
    .where((b) => b.Id.eq(id))
    .expand((x) => x.RoleAssignments)
    .toArrayAsync();
  return rows[0]!;
}

const ada = { Id: 7, Title: "Ada", PrincipalType: 1 };
const auditors = { Id: 3, Title: "Auditors", PrincipalType: 8 };

const options = { ignoreRoles: ["Limited Access"] };

const wantAdaContribute: DesiredPermissions = {
  inherits: false,
  assignments: [{ member: ada, roles: ["Contribute"] }],
};

describe("diffSecurable", () => {
  it("matches when the securable grants exactly what is wanted (ignored roles aside)", async () => {
    const { sp, ctx } = build();
    const entity = await seededContract(sp, ctx, {
      unique: true,
      assignments: [
        { member: ada, roles: ["Contribute"] },
        { member: auditors, roles: ["Limited Access"] }, // the platform's own bookkeeping
      ],
    });

    const report = diffSecurable(entity, wantAdaContribute, options);
    expect(report.status).toBe("matches");
    expect(report.differences).toEqual([]);
    expect(report.unique).toBe(true);
    // What is held is reported whole: an ignored role is not compared, but it is there.
    expect(report.assignments).toEqual([
      { member: ada, roles: ["Contribute"] },
      { member: auditors, roles: ["Limited Access"] },
    ]);
  });

  it("reports missing, wrong-role (exact set), and extra", async () => {
    const { sp, ctx } = build();
    const entity = await seededContract(sp, ctx, {
      unique: true,
      assignments: [
        { member: ada, roles: ["Read"] }, // wanted Contribute
        { member: auditors, roles: ["Contribute"] }, // not wanted at all
      ],
    });
    const desired: DesiredPermissions = {
      inherits: false,
      assignments: [
        { member: ada, roles: ["Contribute"] },
        { member: { Id: 9 }, roles: ["Read"] }, // title-less principal, absent
      ],
    };

    const report = diffSecurable(entity, desired, options);
    expect(report.status).toBe("drift");
    const kinds = report.differences.map((d) => d.kind).sort();
    expect(kinds).toEqual(["extra", "missing", "wrong-role"]);
    // A title-less principal is still nameable.
    expect(
      report.differences.find((d) => d.kind === "missing")!.detail,
    ).toContain("#9");
  });

  it("treats the inherits claim as inheritance alone", async () => {
    const { sp, ctx } = build();
    const inheriting = await seededContract(sp, ctx, {
      assignments: [],
    });
    const unique = await seededContract(sp, ctx, {
      unique: true,
      assignments: [{ member: ada, roles: ["Read"] }],
    });
    const wantInherit: DesiredPermissions = { inherits: true, assignments: [] };

    expect(diffSecurable(inheriting, wantInherit, options).status).toBe(
      "matches",
    );
    const report = diffSecurable(unique, wantInherit, options);
    expect(report.status).toBe("drift");
    expect(report.differences[0]!.kind).toBe("inheritance");
  });

  it("reports a copy, so changing the report leaves the securable as it was read", () => {
    const actual = {
      HasUniqueRoleAssignments: true,
      RoleAssignments: [{ member: ada, roles: ["Read"] }],
    };
    const report = diffSecurable(actual, wantAdaContribute, options);
    report.assignments[0]!.roles.push("Contribute");
    report.assignments.pop();
    expect(actual.RoleAssignments).toEqual([{ member: ada, roles: ["Read"] }]);
  });

  it("filters ignored roles from what is held, not from what is wanted", () => {
    const wanted: DesiredPermissions = {
      inherits: false,
      assignments: [{ member: ada, roles: ["Limited Access"] }],
    };
    const holdsIt = {
      HasUniqueRoleAssignments: true,
      RoleAssignments: wanted.assignments,
    };
    // Naming a platform role is the policy's mistake to see: the grant is planned and the
    // platform refuses it.
    expect(
      diffSecurable(holdsIt, wanted, options).differences.map((d) => d.kind),
    ).toEqual(["missing"]);
    expect(planOperations(holdsIt, wanted, options)).toEqual([
      { kind: "grant", principal: ada, role: "Limited Access" },
    ]);
  });

  it("refuses an entity whose snapshot was never loaded", () => {
    const bare = new Contract();
    bare.Id = 1;
    expect(() => diffSecurable(bare, wantAdaContribute, options)).toThrow(
      InvalidOperationException,
    );
    expect(() => planOperations(bare, wantAdaContribute, options)).toThrow(
      /expand/i,
    );
  });
});

describe("ignoreRoles", () => {
  const visitor = { Id: 5, Title: "Visitor", PrincipalType: 1 };

  it("neither reports nor revokes an ignored role", () => {
    const actual = {
      HasUniqueRoleAssignments: true,
      RoleAssignments: [{ member: visitor, roles: ["Limited Access"] }],
    };
    const desired = { inherits: false, assignments: [] };
    expect(diffSecurable(actual, desired, options).status).toBe("matches");
    expect(planOperations(actual, desired, options)).toEqual([]);
    expect(planOperations(actual, desired, { ignoreRoles: [] })).toEqual([
      { kind: "revoke", principal: visitor, role: "Limited Access" },
    ]);
  });
});

describe("planOperations", () => {
  it("revokes before granting on an already-unique securable — and plans nothing on a match", async () => {
    const { sp, ctx } = build();
    const entity = await seededContract(sp, ctx, {
      unique: true,
      assignments: [
        { member: ada, roles: ["Read"] }, // wrong role → revoke + grant
        { member: auditors, roles: ["Contribute"] }, // unwanted → revoke
      ],
    });

    const plan = planOperations(entity, wantAdaContribute, options);
    expect(plan.map((op) => op.kind)).toEqual(["revoke", "revoke", "grant"]);
    expect(plan[2]).toMatchObject({ principal: ada, role: "Contribute" });

    const matching = await seededContract(sp, ctx, {
      unique: true,
      assignments: [{ member: ada, roles: ["Contribute"] }],
    });
    expect(planOperations(matching, wantAdaContribute, options)).toEqual([]);
  });

  it("breaks then grants the WHOLE desired set on an inheriting securable — no revokes", async () => {
    // What the row shows is the PARENT's: it dies with the break (copyExisting: false), so
    // revoking any of it targets ghosts, and skipping a grant because inheritance already
    // provided the role would lose that access the moment the break lands.
    const { sp, ctx } = build();
    const entity = await seededContract(sp, ctx, {
      assignments: [
        { member: ada, roles: ["Contribute"] }, // inherited AND wanted — still granted
        { member: auditors, roles: ["Contribute"] }, // inherited, unwanted — NOT revoked
      ],
    });

    const plan = planOperations(entity, wantAdaContribute, options);
    expect(plan).toEqual([
      { kind: "break" },
      { kind: "grant", principal: ada, role: "Contribute" },
    ]);
  });

  it("orders operations independently of SharePoint's assignment read order", async () => {
    const { sp, ctx } = build();
    const first = await seededContract(sp, ctx, {
      unique: true,
      assignments: [
        { member: auditors, roles: ["Contribute", "Read"] },
        { member: ada, roles: ["Read"] },
      ],
    });
    const second = await seededContract(sp, ctx, {
      unique: true,
      assignments: [
        { member: ada, roles: ["Read"] },
        { member: auditors, roles: ["Read", "Contribute"] },
      ],
    });
    const planA = planOperations(first, wantAdaContribute, options);
    const planB = planOperations(second, wantAdaContribute, options);
    expect(planB).toEqual(planA);
    expect(planA).toEqual([
      { kind: "revoke", principal: auditors, role: "Contribute" },
      { kind: "revoke", principal: auditors, role: "Read" },
      { kind: "revoke", principal: ada, role: "Read" },
      { kind: "grant", principal: ada, role: "Contribute" },
    ]);
  });

  it("plans a lone reset for a unique securable the policy wants inheriting", async () => {
    const { sp, ctx } = build();
    const entity = await seededContract(sp, ctx, {
      unique: true,
      assignments: [{ member: ada, roles: ["Read"] }],
    });
    expect(
      planOperations(entity, { inherits: true, assignments: [] }, options),
    ).toEqual([{ kind: "reset" }]);
  });
});

describe("applySecurables", () => {
  it("converges several securables in one save, attributing failures per entry", async () => {
    const { sp, ctx, ids, identity } = build();
    const first = await seededContract(sp, ctx, { assignments: [] });
    const third = await seededContract(sp, ctx, { assignments: [] });
    const unsaved = new Contract(); // no Id → its operations fail resolution
    ids.callerRoleOnBreak = "administrator";

    const results = await applySecurables(identity, [
      {
        resource: first,
        plan: planOperations(first, wantAdaContribute, options),
      },
      {
        resource: unsaved,
        plan: [{ kind: "grant", principal: ada, role: "Read" }],
      },
      {
        resource: third,
        plan: planOperations(third, wantAdaContribute, options),
      },
    ]);

    expect(results.map((r) => r.ok)).toEqual([true, false, true]);
    // break + grant, then the revoke of the caller's automatic Full Control
    expect(results[0]).toEqual({ ok: true, applied: 3 });
    expect(results[1]!.applied).toBe(0);
    expect((results[1] as { message: string }).message).toMatch(/failed/);

    // The plans' save, then one more for the callers' automatic assignments — which must
    // land after the grants. copyExisting: false rides the break.
    expect(ids.batches).toEqual([4, 2]);
    expect(ids.calls).toContain(
      `removeRole:row:title:Contracts:${first.Id}:${CALLER_ID}:${FULL_CONTROL_ID}`,
    );
    expect(ids.calls).toContain(
      `breakInheritance:row:title:Contracts:${first.Id}:false:false`,
    );
    expect(ids.calls).toContain(
      `addRole:row:title:Contracts:${first.Id}:${ada.Id}:${CONTRIBUTE_ID}`,
    );
    expect(ids.calls).toContain(
      `addRole:row:title:Contracts:${third.Id}:${ada.Id}:${CONTRIBUTE_ID}`,
    );
  });

  it("costs nothing when every plan is empty", async () => {
    const { sp, ctx, ids, identity } = build();
    const entity = await seededContract(sp, ctx, {
      unique: true,
      assignments: [{ member: ada, roles: ["Contribute"] }],
    });
    const results = await applySecurables(identity, [
      {
        resource: entity,
        plan: planOperations(entity, wantAdaContribute, options),
      },
    ]);
    expect(results).toEqual([{ ok: true, applied: 0 }]);
    expect(ids.batches).toHaveLength(0);
  });

  it("applySecurable is one-entry sugar", async () => {
    const { sp, ctx, identity } = build();
    const entity = await seededContract(sp, ctx, { assignments: [] });
    const result = await applySecurable(
      identity,
      entity,
      planOperations(entity, wantAdaContribute, options),
    );
    expect(result).toEqual({ ok: true, applied: 2 });
  });

  it("saves once after a break when the provider names no role the caller is left with", async () => {
    const { sp, ctx, ids, identity } = build();
    const entity = await seededContract(sp, ctx, { assignments: [] });
    const currentUser = vi.spyOn(ids, "getCurrentUserAsync");
    const byKind = vi.spyOn(identity.roles, "getByKind");

    const result = await applySecurable(
      identity,
      entity,
      planOperations(entity, wantAdaContribute, options),
    );

    expect(result).toEqual({ ok: true, applied: 2 });
    expect(ids.batches).toHaveLength(1);
    expect(currentUser).not.toHaveBeenCalled();
    expect(byKind).not.toHaveBeenCalled();
  });
});

describe("applySecurables when operations do not land", () => {
  it("reports a lost request as uncertain, not a missing permission", async () => {
    const { sp, ctx, ids, identity } = build();
    ids.callerRoleOnBreak = "administrator";
    ids.chunkSize = 2;
    ids.loseChunk = 1;
    const entities = [
      await seededContract(sp, ctx, { assignments: [] }),
      await seededContract(sp, ctx, { assignments: [] }),
      await seededContract(sp, ctx, { assignments: [] }),
    ];

    const results = await applySecurables(
      identity,
      entities.map((resource) => ({
        resource,
        plan: planOperations(resource, wantAdaContribute, options),
      })),
    );

    // Only the first landed whole, so only its caller's automatic role is revoked.
    expect(results[0]).toEqual({ ok: true, applied: 3 });
    expect(ids.calls.filter((c) => c.startsWith("removeRole"))).toEqual([
      `removeRole:row:title:Contracts:${entities[0]!.Id}:${CALLER_ID}:${FULL_CONTROL_ID}`,
    ]);

    const [, lost, unsent] = results;
    if (lost!.ok || unsent!.ok) throw new Error("expected both to fail");
    expect(lost!.applied).toBe(0);
    expect(lost!.failures.map((f) => f.outcome)).toEqual([
      "unknown",
      "unknown",
    ]);
    expect(lost!.message).toBe(
      "0 of 2 operations applied. The save did not complete: 2 may or may not have been applied.",
    );
    expect(unsent!.failures.map((f) => f.outcome)).toEqual([
      "notSent",
      "notSent",
    ]);
    expect(unsent!.message).toBe(
      "0 of 2 operations applied. The save did not complete: 2 were not sent.",
    );
    expect(identity.hasChanges).toBe(false);
  });

  it("counts what is uncertain and what was not sent separately", async () => {
    const { sp, ctx, ids, identity } = build();
    ids.chunkSize = 1;
    ids.loseChunk = 1;
    const entity = await seededContract(sp, ctx, { assignments: [] });
    const result = await applySecurable(identity, entity, [
      { kind: "break" },
      { kind: "grant", principal: ada, role: "Contribute" },
      { kind: "grant", principal: ada, role: "Read" },
    ]);
    if (result.ok) throw new Error("expected a failure");
    expect(result.applied).toBe(1);
    expect(result.failures[0]!.outcome).toBe("unknown");
    expect(result.message).toBe(
      "1 of 3 operations applied. The save did not complete: 1 may or may not have been applied, and 1 was not sent.",
    );
  });

  it("claims no lost connection when the provider returned no result", async () => {
    const { sp, ctx, ids, identity } = build();
    const entity = await seededContract(sp, ctx, { assignments: [] });
    const execute = ids.executeBatchAsync.bind(ids);
    vi.spyOn(ids, "executeBatchAsync").mockImplementationOnce(
      async (ops, opts) => (await execute(ops, opts)).slice(0, 1),
    );
    const result = await applySecurable(
      identity,
      entity,
      planOperations(entity, wantAdaContribute, options),
    );
    if (result.ok) throw new Error("expected a failure");
    expect(result.message).toBe(
      "1 of 2 operations applied. The save did not complete: 1 may or may not have been applied.",
    );
  });

  it("tells a refusal and a lost request apart in one result", async () => {
    const { sp, ctx, ids, identity } = build();
    ids.chunkSize = 1;
    ids.loseChunk = 2;
    const entity = await seededContract(sp, ctx, { assignments: [] });
    const execute = ids.executeBatchAsync.bind(ids);
    vi.spyOn(ids, "executeBatchAsync").mockImplementationOnce(
      async (ops, opts) =>
        (await execute(ops, opts)).map((result, i) =>
          i === 1
            ? {
                kind: "failure",
                clientToken: result.clientToken,
                status: 403,
                body: "Denied",
              }
            : result,
        ),
    );

    const result = await applySecurable(identity, entity, [
      { kind: "break" },
      { kind: "grant", principal: ada, role: "Contribute" },
      { kind: "grant", principal: ada, role: "Read" },
      { kind: "grant", principal: auditors, role: "Read" },
    ]);
    if (result.ok) throw new Error("expected a failure");
    expect(ids.batches).toEqual([1, 1, 1]);
    expect(result.applied).toBe(1);
    expect(result.failures.map((f) => f.outcome)).toEqual([
      "failed",
      "unknown",
      "notSent",
    ]);
    expect(result.message).toBe(
      "1 of 4 operations applied, 1 failed. Denied (HTTP 403). The save did not complete: 1 may or may not have been applied, and 1 was not sent.",
    );
  });

  it("reports a loss in the save that revokes the caller's automatic role", async () => {
    const { sp, ctx, ids, identity } = build();
    ids.callerRoleOnBreak = "administrator";
    const entity = await seededContract(sp, ctx, { assignments: [] });
    const execute = ids.executeBatchAsync.bind(ids);
    vi.spyOn(ids, "executeBatchAsync").mockImplementationOnce(
      async (ops, opts) => {
        const results = await execute(ops, opts);
        ids.loseChunk = 0; // the next save's only request
        return results;
      },
    );

    const result = await applySecurable(
      identity,
      entity,
      planOperations(entity, wantAdaContribute, options),
    );
    if (result.ok) throw new Error("expected a failure");
    expect(result.applied).toBe(2);
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]).toMatchObject({
      outcome: "unknown",
      operation: { op: "revoke" },
    });
    expect(result.message).not.toMatch(/permission/i);
    expect(result.message).toMatch(/^2 of 3 operations applied\./);
  });

  it("quotes the platform's own error when an operation was refused", async () => {
    const { sp, ctx, ids, identity } = buildSharePointLike();
    ids.failGrantsTo.add(ada.Id);
    const entity = await seededContract(sp, ctx, { assignments: [] });
    const result = await applySecurable(
      identity,
      entity,
      planOperations(entity, wantAdaContribute, options),
    );
    if (result.ok) throw new Error("expected a failure");
    expect(result.failures.map((f) => f.outcome)).toEqual(["failed"]);
    expect(result.message).toBe(
      "1 of 2 operations applied, 1 failed. Boom (HTTP 500).",
    );
    expect(result.message).not.toContain("You may not have permission");
    expect(result.message).not.toContain("connection");
  });

  it("does not blame permissions for a reference that did not resolve", async () => {
    const { sp, ctx, identity } = build();
    const entity = await seededContract(sp, ctx, {
      unique: true,
      assignments: [],
    });
    const result = await applySecurable(identity, entity, [
      { kind: "grant", principal: ada, role: "No Such Role" },
    ]);
    if (result.ok) throw new Error("expected a failure");
    expect(result.failures.map((f) => f.outcome)).toEqual(["failed"]);
    expect(result.message).toBe("0 of 1 operations applied, 1 failed.");
  });
});

describe("applySecurables after a no-copy break (SharePoint adds the caller)", () => {
  const me = { Id: CALLER_ID, Title: "Test User", PrincipalType: 1 };

  it("leaves exactly the wanted assignments — the caller's automatic Full Control is revoked last", async () => {
    const { sp, ctx, ids, identity } = buildSharePointLike();
    const entity = await seededContract(sp, ctx, { assignments: [] });

    const result = await applySecurable(
      identity,
      entity,
      planOperations(entity, wantAdaContribute, options),
    );

    expect(result).toEqual({ ok: true, applied: 3 });
    expect(ids.effective(`row:title:Contracts:${entity.Id}`)).toEqual([
      `${ada.Id}:${CONTRIBUTE_ID}`,
    ]);
  });

  it("keeps the caller's wanted roles but still drops the Full Control nobody asked for", async () => {
    const { sp, ctx, ids, identity } = buildSharePointLike();
    const entity = await seededContract(sp, ctx, { assignments: [] });

    await applySecurable(
      identity,
      entity,
      planOperations(
        entity,
        {
          inherits: false,
          assignments: [{ member: me, roles: ["Read"] }],
        },
        options,
      ),
    );

    expect(ids.effective(`row:title:Contracts:${entity.Id}`)).toEqual([
      `${CALLER_ID}:${READ_ID}`,
    ]);
  });

  it("leaves the caller's Full Control alone when the policy grants it", async () => {
    const { sp, ctx, ids, identity } = buildSharePointLike();
    const entity = await seededContract(sp, ctx, { assignments: [] });

    const result = await applySecurable(
      identity,
      entity,
      planOperations(
        entity,
        {
          inherits: false,
          assignments: [{ member: me, roles: ["Contrôle total"] }],
        },
        options,
      ),
    );

    expect(result).toEqual({ ok: true, applied: 2 });
    expect(ids.batches).toHaveLength(1);
    expect(ids.effective(`row:title:Contracts:${entity.Id}`)).toEqual([
      `${CALLER_ID}:${FULL_CONTROL_ID}`,
    ]);
  });

  it("quotes the error when the caller-cleanup revoke is refused", async () => {
    const { sp, ctx, ids, identity } = buildSharePointLike();
    const entity = await seededContract(sp, ctx, { assignments: [] });
    ids.failRevokesTo.add(CALLER_ID);

    const result = await applySecurable(
      identity,
      entity,
      planOperations(entity, wantAdaContribute, options),
    );

    if (result.ok) throw new Error("expected a failure");
    expect(result.applied).toBe(2);
    expect(result.failures).toHaveLength(1);
    expect(result.failures[0]).toMatchObject({
      outcome: "failed",
      operation: { op: "revoke" },
      error: { message: "Cleanup denied (HTTP 500)" },
    });
    expect(result.message).toBe(
      "2 of 3 operations applied, 1 failed. Cleanup denied (HTTP 500).",
    );
  });

  it("does not revoke the caller from a part-applied securable, so a re-run can still converge it", async () => {
    const { sp, ctx, ids, identity } = buildSharePointLike();
    const entity = await seededContract(sp, ctx, { assignments: [] });
    ids.failGrantsTo.add(ada.Id);

    const result = await applySecurable(
      identity,
      entity,
      planOperations(entity, wantAdaContribute, options),
    );

    expect(result.ok).toBe(false);
    expect(result.applied).toBe(1); // the break
    expect(ids.batches).toHaveLength(1);
    expect(ids.effective(`row:title:Contracts:${entity.Id}`)).toEqual([
      `${CALLER_ID}:${FULL_CONTROL_ID}`,
    ]);
  });

  it("converges several broken securables with one extra save", async () => {
    const { sp, ctx, ids, identity } = buildSharePointLike();
    const a = await seededContract(sp, ctx, { assignments: [] });
    const b = await seededContract(sp, ctx, { assignments: [] });

    const results = await applySecurables(identity, [
      { resource: a, plan: planOperations(a, wantAdaContribute, options) },
      { resource: b, plan: planOperations(b, wantAdaContribute, options) },
    ]);

    expect(results).toEqual([
      { ok: true, applied: 3 },
      { ok: true, applied: 3 },
    ]);
    expect(ids.batches).toEqual([4, 2]);
    for (const e of [a, b]) {
      expect(ids.effective(`row:title:Contracts:${e.Id}`)).toEqual([
        `${ada.Id}:${CONTRIBUTE_ID}`,
      ]);
    }
  });

  it("refuses before sending anything when the site has no Full Control role to revoke", async () => {
    const sp = new FakeStorageProvider();
    const ids = new SharePointLikeFake();
    const ctx = initSpeelDbContext(Ctx, (b) => b.useProvider(sp));
    const identity = initSpeelIdentity(ctx, (b) => b.useProvider(ids));
    ids.seedRoleDefinition({ Id: CONTRIBUTE_ID, Name: "Contribute" });
    const entity = await seededContract(sp, ctx, { assignments: [] });

    await expect(
      applySecurable(
        identity,
        entity,
        planOperations(entity, wantAdaContribute, options),
      ),
    ).rejects.toBeInstanceOf(InvalidOperationException);
    expect(ids.batches).toHaveLength(0);
  });
});
