// test/unit/Save/SaveExecutor.batchOutcome.test.ts
import { describe, it, expect } from "vitest";
import { SaveExecutor } from "../../../src/Save/SaveExecutor.js";
import { ChangeTracker } from "../../../src/ChangeTracker/ChangeTracker.js";
import { EntityState } from "../../../src/ChangeTracker/EntityEntry.js";
import { Model } from "../../../src/Metadata/Model.js";
import { EntityType } from "../../../src/Metadata/EntityType.js";
import { Property } from "../../../src/Metadata/Property.js";
import {
  DbBatchOutcomeUnknownException,
  DbUpdateException,
} from "../../../src/errors.js";
import { BatchOutcomeUnknownError } from "../../../src/providers/ISharePointProvider.js";
import { FakeStorageProvider } from "../fakes/FakeStorageProvider.js";

class Post {
  Id?: number;
  Title?: string;
}

function setup() {
  const id = new Property({
    propertyName: "Id",
    columnName: "ID",
    displayName: "ID",
    config: { kind: "Number" },
    required: true,
    readOnly: true,
    key: true,
  });
  const title = new Property({
    propertyName: "Title",
    columnName: "Title",
    displayName: "Title",
    config: { kind: "Text", multiline: false },
    required: false,
    readOnly: false,
    key: false,
  });
  const et = new EntityType<Post>({
    ctor: Post,
    list: { kind: "title", value: "Posts" },
    properties: [id, title],
  });
  const model = new Model([et]);
  const provider = new FakeStorageProvider();
  const tracker = new ChangeTracker(model);
  return { model, provider, tracker };
}

describe("SaveExecutor when a batch outcome is unknown", () => {
  it("throws DbBatchOutcomeUnknownException with every affected entry left pending", async () => {
    const { model, provider, tracker } = setup();
    const a = new Post();
    a.Title = "A";
    tracker.track(a, EntityState.Added);
    const b = new Post();
    b.Title = "B";
    tracker.track(b, EntityState.Added);
    const inner = new BatchOutcomeUnknownError("reply could not be read");
    provider.executeBatchAsync = async () => {
      throw inner;
    };
    const error = await new SaveExecutor(model, provider, tracker)
      .saveChangesAsync({ batched: true })
      .catch((err: unknown) => err);
    expect(error).toBeInstanceOf(DbBatchOutcomeUnknownException);
    expect(error).toBeInstanceOf(DbUpdateException);
    const ex = error as DbBatchOutcomeUnknownException;
    expect(ex.entries).toEqual([
      tracker.entries(Post)[0],
      tracker.entries(Post)[1],
    ]);
    expect(ex.innerError).toBe(inner);
    expect(ex.message).toContain("unknown outcome (2 entries)");
    expect(ex.message).toContain("may write them twice");
    expect(tracker.entries(Post).map((e) => e.state)).toEqual([
      EntityState.Added,
      EntityState.Added,
    ]);
  });

  it("keeps a plain transport failure a save failure, not an unknown outcome", async () => {
    const { model, provider, tracker } = setup();
    const a = new Post();
    a.Title = "A";
    tracker.track(a, EntityState.Added);
    const wire = Object.assign(new Error("HTTP 500"), { status: 500 });
    provider.executeBatchAsync = async () => {
      throw wire;
    };
    expect(
      await new SaveExecutor(model, provider, tracker)
        .saveChangesAsync({ batched: true })
        .catch((err: unknown) => err),
    ).toBe(wire);
    expect(tracker.entries(Post)[0]!.state).toBe(EntityState.Added);
  });
});
