import { test, expect } from "@playwright/test";
import { parseRoute } from "../../src/app/route";

test.describe("parseRoute", () => {
  test("a bare URL opens Projects with nothing selected", () => {
    expect(parseRoute({ view: null, project: null, tab: null })).toEqual({
      view: "projects",
      project: undefined,
      tab: undefined,
    });
  });

  test("an unknown view falls back to Projects and keeps the rest", () => {
    expect(parseRoute({ view: "nonsense", project: 3, tab: "x" })).toEqual({
      view: "projects",
      project: 3,
      tab: "x",
    });
  });

  test("a project id that is not a positive integer is dropped", () => {
    for (const bad of [0, -2, 1.5]) {
      expect(
        parseRoute({ view: "projects", project: bad, tab: null }).project,
      ).toBeUndefined();
    }
  });
});
