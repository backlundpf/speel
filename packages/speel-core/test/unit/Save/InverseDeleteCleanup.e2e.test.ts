import { describe, it, expect } from "vitest";
import {
  DbContext,
  ModelBuilder,
  initSpeelDbContext,
} from "../../../src/index.js";
import { FakeStorageProvider } from "../fakes/FakeStorageProvider.js";
import type { IListHandle } from "../../../src/types.js";

class Parent {
  Id?: number;
  Title: string | null = null;
  Children: Child[] | null = null;
}
class Child {
  Id?: number;
  Title: string | null = null;
  Parent: Parent | null = null;
  ParentId: number | null = null;
}

class Ctx extends DbContext {
  public parents = this.set(Parent);
  public children = this.set(Child);
  protected override onModelCreating(b: ModelBuilder): void {
    b.entity(Parent, (e) => {
      e.toList("Parents");
      e.property((x) => x.Title).isText();
      e.hasMany(Child, (x) => x.Children).withOne((c) => c.Parent);
    });
    b.entity(Child, (e) => {
      e.toList("Children");
      e.property((x) => x.Title).isText();
      e.hasOne(Parent, (x) => x.Parent).withMany((p) => p.Children);
    });
  }
}

const parentsList: IListHandle = { kind: "title", value: "Parents" };

describe("deleted inverse child cleanup", () => {
  it("drops the deleted child from a tracked parent and does not throw later", async () => {
    const provider = new FakeStorageProvider();
    const ctx = initSpeelDbContext(Ctx, (b) => b.useProvider(provider));
    const parent = Object.assign(new Parent(), { Title: "P" });
    ctx.parents.add(parent);
    await ctx.saveChangesAsync();

    // Eager-load the collection while it is empty; later a re-query/re-attach can
    // put a server child in this collection without refreshing the original baseline.
    await ctx.parents.include((x) => x.Children).toArrayAsync();
    expect(parent.Children ?? []).toEqual([]);

    const child = Object.assign(new Child(), {
      Title: "C",
      ParentId: parent.Id,
    });
    ctx.children.add(child);
    await ctx.saveChangesAsync();

    await ctx.parents.include((x) => x.Children).toArrayAsync();
    const children = parent.Children;
    expect(children?.map((c) => c.Id)).toEqual([child.Id]);
    ctx.children.remove(child);
    await ctx.saveChangesAsync();
    expect(parent.Children).toBe(children);
    expect(children).toEqual([]);

    parent.Title = "P2";
    await ctx.saveChangesAsync();
    const saved = await provider.getItemsByIdsAsync(
      parentsList,
      [parent.Id!],
      ["Title"],
    );
    expect((saved[0] as { Title?: string }).Title).toBe("P2");
  });
});
