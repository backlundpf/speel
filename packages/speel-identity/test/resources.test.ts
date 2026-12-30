import { describe, it, expect } from "vitest";
import { resourceKey, root, row } from "../src/Permissions/resources.js";
import { rowIn, source } from "./platform.js";

class Contract {
  Id?: number;
}

describe("resource descriptors", () => {
  it("keys the three scopes, a source by core's own source key", () => {
    expect(resourceKey(root())).toBe("root");
    expect(resourceKey(source("Contracts"))).toBe("title:Contracts");
    expect(resourceKey(rowIn("Contracts", 4))).toBe("title:Contracts:4");
    expect(
      resourceKey({ kind: "source", source: { kind: "id", value: "a-guid" } }),
    ).toBe("id:a-guid");
  });

  it("distinguishes two rows of the same source", () => {
    // Grouping a save by resource depends on this: two rows sharing a bucket would apply
    // one row's inheritance break before the other's grants.
    expect(resourceKey(rowIn("Contracts", 4))).not.toBe(
      resourceKey(rowIn("Contracts", 5)),
    );
  });

  it("names a row by its type, leaving the source to be resolved later", () => {
    expect(row(Contract, 4)).toEqual({ kind: "row", source: Contract, id: 4 });
  });
});
