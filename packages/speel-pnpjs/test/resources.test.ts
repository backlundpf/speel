import { describe, it, expect } from "vitest";
import { itemIn, list, web } from "../src/index.js";

describe("SharePoint's names for resources", () => {
  it("builds the neutral descriptors identity addresses", () => {
    const contracts = { kind: "title", value: "Contracts" };
    expect(web()).toEqual({ kind: "root" });
    expect(list("Contracts")).toEqual({ kind: "source", source: contracts });
    expect(itemIn("Contracts", 4)).toEqual({
      kind: "row",
      source: contracts,
      id: 4,
    });
  });
});
