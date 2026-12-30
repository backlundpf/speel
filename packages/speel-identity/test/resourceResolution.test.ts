import { describe, it, expect } from "vitest";
import {
  DbContext,
  initSpeelDbContext,
  InvalidOperationException,
  SiteUser,
  type ModelBuilder,
} from "@speel/core";
import { FakeStorageProvider } from "@speel/core/testing";
import { IdentityDbContext } from "../src/IdentityDbContext.js";
import { ResourceResolver } from "../src/Permissions/ResourceResolver.js";
import { root, row } from "../src/Permissions/resources.js";
import { rowIn, source } from "./platform.js";

class Contract {
  Id?: number;
  Title?: string;
}
/** An entity with a column of its own named `kind`, holding a descriptor's word. */
class Site {
  Id?: number;
  kind = "root";
}
class Unmapped {
  Id?: number;
}

const INVOICES_ID = "3f0c1c1e-7f0a-4a39-9d0c-2b8f6f3f1a11";
class Invoice {
  Id?: number;
  Title?: string;
}

class Ctx extends IdentityDbContext {
  public contracts = this.set(Contract);
  protected override onModelCreating(b: ModelBuilder): void {
    super.onModelCreating(b);
    b.entity(Contract, (e) => {
      e.toList("Contracts");
      e.property((p) => p.Title).isText();
    });
    b.entity(Site, (e) => {
      e.toList("Sites");
      e.property((p) => p.kind).isText();
    });
    b.entity(Invoice, (e) => {
      e.toList({ id: INVOICES_ID });
      e.property((p) => p.Title).isText();
    });
  }
}

const db: DbContext = initSpeelDbContext(Ctx, (b) =>
  b.useProvider(new FakeStorageProvider()),
);
const resolver = new ResourceResolver(db);

function saved<T extends { Id?: number }>(type: new () => T, id: number): T {
  return Object.assign(new type(), { Id: id });
}

describe("ResourceResolver", () => {
  it("resolves a type to its source", () => {
    expect(resolver.resolve(Contract)).toEqual(source("Contracts"));
    expect(resolver.resolve({ kind: "source", source: Contract })).toEqual(
      source("Contracts"),
    );
  });

  it("resolves an entity, and a row named by type, to the row", () => {
    expect(resolver.resolve(saved(Contract, 7))).toEqual(rowIn("Contracts", 7));
    expect(resolver.resolve(row(Contract, 7))).toEqual(rowIn("Contracts", 7));
  });

  it("resolves a type bound to its list by id", () => {
    const invoices = { kind: "id", value: INVOICES_ID };
    expect(resolver.resolve(Invoice)).toEqual({
      kind: "source",
      source: invoices,
    });
    expect(resolver.resolve(saved(Invoice, 7))).toEqual({
      kind: "row",
      source: invoices,
      id: 7,
    });
  });

  it("does not mistake an entity's own `kind` for a descriptor's", () => {
    // Read as a descriptor, this one row would be answered as the whole site.
    expect(resolver.resolve(saved(Site, 7))).toEqual(rowIn("Sites", 7));
  });

  it("passes already resolved descriptors through", () => {
    expect(resolver.resolve(root())).toEqual(root());
    expect(resolver.resolve(source("Contracts"))).toEqual(source("Contracts"));
    expect(resolver.resolve(rowIn("Contracts", 9))).toEqual(
      rowIn("Contracts", 9),
    );
  });

  it("names the entity when it has no Id yet", () => {
    // An unsaved entity has no row to secure; the message has to say which one.
    expect(() => resolver.resolve(new Contract())).toThrow(/Contract/);
    expect(() => resolver.resolve(new Contract())).toThrow(
      InvalidOperationException,
    );
  });

  it("throws, naming the type, when it is not registered", () => {
    expect(() => resolver.resolve(saved(Unmapped, 4))).toThrow(/Unmapped/);
    expect(() => resolver.resolve(Unmapped)).toThrow(/Unmapped/);
    expect(() => resolver.resolve(row(Unmapped, 4))).toThrow(/Unmapped/);
  });

  it("throws, naming the type, when it is not mapped to a list", () => {
    expect(() => resolver.resolve(SiteUser)).toThrow(InvalidOperationException);
    expect(() => resolver.resolve(SiteUser)).toThrow(/SiteUser/);
  });

  it("refuses a missing resource, saying how to ask about the root", () => {
    expect(() => resolver.resolve(undefined as never)).toThrow(
      InvalidOperationException,
    );
    expect(() => resolver.resolve(undefined as never)).toThrow(/root\(\)/);
  });

  it("refuses a row with no id, saying which part is missing", () => {
    const loading = row(Contract, undefined as never);
    expect(() => resolver.resolve(loading)).toThrow(InvalidOperationException);
    expect(() => resolver.resolve(loading)).toThrow(/id is undefined/);
  });

  it("refuses a row with no type, saying which part is missing", () => {
    const untyped = row(undefined as never, 7);
    expect(() => resolver.resolve(untyped)).toThrow(InvalidOperationException);
    expect(() => resolver.resolve(untyped)).toThrow(/type is undefined/);
  });
});
