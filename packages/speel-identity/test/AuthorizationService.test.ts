import { describe, it, expect } from "vitest";
import {
  initSpeelDbContext,
  InvalidOperationException,
  type ModelBuilder,
} from "@speel/core";
import { FakeStorageProvider } from "@speel/core/testing";
import { FakeIdentityProvider } from "../src/testing/FakeIdentityProvider.js";
import { IdentityDbContext } from "../src/IdentityDbContext.js";
import { initSpeelIdentity } from "../src/initSpeelIdentity.js";
import type { PolicyBuilder } from "../src/Authorization/PolicyBuilder.js";
import { root, row } from "../src/Permissions/resources.js";
import { rowIn, source } from "./platform.js";

class Contract {
  Id?: number;
  Title?: string;
}
class TestContext extends IdentityDbContext {
  contracts = this.set(Contract);
  protected override onModelCreating(b: ModelBuilder): void {
    super.onModelCreating(b);
    b.entity(Contract, (e) => {
      e.toList("Contracts");
      e.property((p) => p.Title).isText();
    });
  }
}

const CONTRACTS = source("Contracts");
const CONTRIBUTE = 1073741827;

function build(policies: Record<string, (p: PolicyBuilder) => void> = {}) {
  const sp = new FakeStorageProvider();
  const ids = new FakeIdentityProvider();
  const db = initSpeelDbContext(TestContext, (b) => b.useProvider(sp));
  const identity = initSpeelIdentity(db, (b) => {
    b.useProvider(ids);
    for (const [name, build_] of Object.entries(policies))
      b.addPolicy(name, build_);
  });
  return { identity, ids, sp };
}

describe("AuthorizationService", () => {
  it("asks about the root and the current user by default", async () => {
    const { identity, ids } = build();
    ids.seedPermissions(root(), ["managePermissions"]);
    expect(
      await identity.authorization.hasPermission("managePermissions"),
    ).toBe(true);
    expect(await identity.authorization.hasPermission("delete")).toBe(false);
    expect(ids.reads).toEqual(["root|"]);
  });

  it("scopes the question to a resource", async () => {
    const { identity, ids } = build();
    ids.seedPermissions(CONTRACTS, ["create"]);
    expect(
      await identity.authorization.hasPermission("create", source("Contracts")),
    ).toBe(true);
    expect(await identity.authorization.hasPermission("create", root())).toBe(
      false,
    );
  });

  it("fetches the permissions once per resource and reuses them across kinds", async () => {
    const { identity, ids } = build();
    ids.seedPermissions(CONTRACTS, ["read", "create"]);
    await identity.authorization.hasPermission("read", source("Contracts"));
    await identity.authorization.hasPermission("create", source("Contracts"));
    await identity.authorization.hasPermission("delete", source("Contracts"));
    // Three questions, one round trip — the entire reason the seam returns the whole set.
    expect(ids.reads).toEqual(["title:Contracts|"]);
  });

  it("shares one answer between a type and the source it is bound to", async () => {
    const { identity, ids } = build();
    await identity.authorization.hasPermission("read", Contract);
    await identity.authorization.hasPermission("read", CONTRACTS);
    expect(ids.reads).toEqual(["title:Contracts|"]);
  });

  it("asks about the row when handed an entity", async () => {
    const { identity, ids } = build();
    ids.seedPermissions(rowIn("Contracts", 7), ["update"]);
    const contract = new Contract();
    contract.Id = 7;
    const auth = identity.authorization;
    expect(await auth.hasPermission("update", contract)).toBe(true);
    expect(await auth.hasPermission("update", row(Contract, 7))).toBe(true);
    expect(await auth.hasPermission("update", Contract)).toBe(false);
  });

  it("does not share an answer between a row and a source titled like its key", async () => {
    const { identity, ids } = build();
    ids.seedPermissions(rowIn("Contracts", 4), ["update"]);
    ids.seedPermissions(source("Contracts:4"), ["read"]);
    const auth = identity.authorization;
    expect(await auth.hasPermission("update", row(Contract, 4))).toBe(true);
    expect(await auth.hasPermission("update", source("Contracts:4"))).toBe(
      false,
    );
    expect(ids.reads).toHaveLength(2);
  });

  it("takes an undefined user to mean the current one", async () => {
    const { identity, ids } = build({
      Publish: (p) => p.requirePermission("create"),
    });
    ids.seedPermissions(CONTRACTS, ["create"]);
    const auth = identity.authorization;
    expect(await auth.hasPermission("create", CONTRACTS, undefined)).toBe(true);
    expect(await auth.authorize("Publish", CONTRACTS, undefined)).toBe(true);
    expect(
      (await auth.effectivePermissions(CONTRACTS, undefined)).has("create"),
    ).toBe(true);
    expect(ids.reads).toEqual(["title:Contracts|"]);
  });

  it("refuses an explicit undefined resource instead of answering for the root", async () => {
    const { identity, ids } = build({
      Publish: (p) => p.requirePermission("update"),
      PublishContracts: (p) => p.requirePermission("update").on(CONTRACTS),
    });
    ids.seedPermissions(root(), ["update"]);
    ids.seedPermissions(CONTRACTS, ["update"]);
    const auth = identity.authorization;

    for (const asked of [
      () => auth.hasPermission("update", undefined as never),
      () => auth.hasPermission("update", undefined as never, "ada"),
      () => auth.effectivePermissions(undefined as never),
      () => auth.authorize("Publish", undefined as never),
      // Not the policy's own scope either: the caller named a resource and it was missing.
      () => auth.authorize("PublishContracts", undefined as never),
    ]) {
      const refused = await asked().catch((e: unknown) => e);
      expect(refused).toBeInstanceOf(InvalidOperationException);
      expect((refused as Error).message).toMatch(/root\(\)/);
    }
    expect(ids.reads).toEqual([]);
  });

  it("caches per user, not just per resource", async () => {
    const { identity, ids, sp } = build();
    sp.seedPrincipal({
      Id: 8,
      Title: "Grace",
      LoginName: "grace",
      PrincipalType: 1,
    });
    ids.seedPermissions(CONTRACTS, ["create"]);
    ids.seedPermissions(CONTRACTS, [], "grace");
    expect(
      await identity.authorization.hasPermission("create", source("Contracts")),
    ).toBe(true);
    expect(
      await identity.authorization.hasPermission(
        "create",
        source("Contracts"),
        "grace",
      ),
    ).toBe(false);
    expect(ids.reads).toEqual(["title:Contracts|", "title:Contracts|grace"]);
  });

  it("does not cache a failed read", async () => {
    const { identity, ids } = build();
    let calls = 0;
    ids.getEffectivePermissionsAsync = () => {
      calls += 1;
      return calls === 1
        ? Promise.reject(new Error("boom"))
        : Promise.resolve(new Set<never>());
    };
    await expect(
      identity.authorization.hasPermission("managePermissions"),
    ).rejects.toThrow("boom");
    await identity.authorization.hasPermission("managePermissions");
    expect(calls).toBe(2);
  });

  it("drops the cache after a save, because the save changed the answers", async () => {
    const { identity, ids, sp } = build();
    sp.seedPrincipal({
      Id: 3,
      Title: "Auditors",
      LoginName: "Auditors",
      PrincipalType: 8,
    });
    ids.seedRoleDefinition({
      Id: CONTRIBUTE,
      Name: "Contribute",
      Kind: "contributor",
    });
    ids.seedPermissions(CONTRACTS, ["read"]);

    await identity.authorization.hasPermission("read", source("Contracts"));
    identity.permissions
      .for(source("Contracts"))
      .grant("Auditors", "Contribute");
    await identity.saveChangesAsync();
    await identity.authorization.hasPermission("read", source("Contracts"));

    expect(ids.reads).toEqual(["title:Contracts|", "title:Contracts|"]);
  });

  it("exposes the whole set for surfaces that display capability", async () => {
    const { identity, ids } = build();
    ids.seedPermissions(CONTRACTS, ["create"]);
    const granted = await identity.authorization.effectivePermissions(
      source("Contracts"),
    );
    expect([...granted]).toEqual(["create"]);
  });
});
