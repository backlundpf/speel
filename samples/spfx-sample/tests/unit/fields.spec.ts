import { test, expect } from "@playwright/test";
import { filledFields } from "../../src/app/shared/fields";

test("filled fields keep their order and drop empty values", () => {
  const entity = {
    A: "x",
    B: null,
    C: "",
    D: [],
    E: false,
    F: 0,
    G: ["t"],
    H: "  ",
  };
  expect(filledFields(entity, ["G", "A", "B", "C", "D", "E", "F", "H"])).toEqual([
    "G",
    "A",
    "E",
    "F",
  ]);
});

test("a navigation not loaded yet counts as filled when its key is set", () => {
  const entity = { Owner: null, OwnerId: 7, Tags: null, TagsId: [] };
  expect(filledFields(entity, ["Owner", "Tags"])).toEqual(["Owner"]);
});
