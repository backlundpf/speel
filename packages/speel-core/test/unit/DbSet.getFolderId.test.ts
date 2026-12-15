import { describe, it, expect, beforeEach } from "vitest";
import { ModelBuilder } from "../../src/ModelBuilder/ModelBuilder.js";
import { ChangeTracker } from "../../src/ChangeTracker/ChangeTracker.js";
import { DbSet } from "../../src/DbSet.js";
import { SpeelEntity } from "../../src/SpeelEntity.js";
import { FakeStorageProvider } from "./fakes/FakeStorageProvider.js";
import { TestPrincipal as Principal } from "./fakes/testPrincipals.js";
import { InvalidOperationException } from "../../src/errors.js";

class Task extends SpeelEntity {
  Title: string | null = null;
}

function buildModel() {
  const mb = new ModelBuilder();
  mb.entity(Principal, (b) =>
    b.toProviderSource({ kind: "provider", key: "principals" }),
  );
  mb.entity(Task, (b) => {
    b.toList("Tasks");
    b.property((e) => e.Title).isText();
  });
  return mb.build();
}

describe("DbSet.getFolderIdAsync", () => {
  let provider: FakeStorageProvider;
  let set: DbSet<Task>;

  beforeEach(() => {
    provider = new FakeStorageProvider();
    const model = buildModel();
    set = new DbSet<Task>(
      Task,
      model,
      provider,
      new ChangeTracker(model, provider),
    );
  });

  it("resolves a folder's list-item id, normalizing the path", async () => {
    await set.ensureFolderAsync("a/b");
    const id = await set.getFolderIdAsync("a/b");
    expect(Number.isInteger(id) && id! > 0).toBe(true);
    expect(await set.getFolderIdAsync("/a/b/")).toBe(id);
    expect(await set.getFolderIdAsync("a/b")).toBe(id);
    const parent = await set.getFolderIdAsync("a");
    expect(Number.isInteger(parent) && parent! > 0).toBe(true);
    expect(parent).not.toBe(id);
  });

  it("returns null when no folder is there", async () => {
    expect(await set.getFolderIdAsync("missing")).toBeNull();
  });

  it("refuses the list root and paths that escape it", async () => {
    await expect(set.getFolderIdAsync("")).rejects.toBeInstanceOf(
      InvalidOperationException,
    );
    await expect(set.getFolderIdAsync("a/../..")).rejects.toBeInstanceOf(
      InvalidOperationException,
    );
  });
});
