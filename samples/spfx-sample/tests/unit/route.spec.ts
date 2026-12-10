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
    expect(parseRoute({ view: "nonsense", project: 3, tab: "tasks" })).toEqual({
      view: "projects",
      project: 3,
      tab: "tasks",
    });
  });

  test("an open project with no tab opens its Overview", () => {
    expect(parseRoute({ view: null, project: 3, tab: null }).tab).toBe(
      "overview",
    );
  });

  test("an unknown tab opens the project's Overview", () => {
    expect(parseRoute({ view: null, project: 3, tab: "bogus" }).tab).toBe(
      "overview",
    );
  });

  test("a known tab opens that tab", () => {
    expect(parseRoute({ view: null, project: 3, tab: "files" }).tab).toBe(
      "files",
    );
  });

  test("the Risks tab opens Risks", () => {
    expect(parseRoute({ view: null, project: 3, tab: "risks" }).tab).toBe(
      "risks",
    );
  });

  test("the Status tab opens Status", () => {
    expect(parseRoute({ view: null, project: 3, tab: "status" }).tab).toBe(
      "status",
    );
  });

  test("a tab without a project means nothing", () => {
    expect(
      parseRoute({ view: null, project: null, tab: "tasks" }).tab,
    ).toBeUndefined();
  });

  test("view=risks opens the risk register", () => {
    expect(parseRoute({ view: "risks", project: null, tab: null }).view).toBe(
      "risks",
    );
  });

  test("a project and tab mean nothing off the Projects screen", () => {
    expect(parseRoute({ view: "risks", project: 3, tab: "tasks" })).toEqual({
      view: "risks",
      project: undefined,
      tab: undefined,
    });
  });

  test("view=reports opens Reports, with no project or tab", () => {
    expect(parseRoute({ view: "reports", project: 3, tab: "tasks" })).toEqual({
      view: "reports",
      project: undefined,
      tab: undefined,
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
