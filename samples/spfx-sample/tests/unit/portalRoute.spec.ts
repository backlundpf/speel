import { test, expect } from "@playwright/test";
import { PORTAL_TABS, parsePortalRoute } from "../../src/portal/route";

const raw = (
  r: Partial<{ view: string; project: number; tab: string }>,
): { view: string | null; project: number | null; tab: string | null } => ({
  view: r.view ?? null,
  project: r.project ?? null,
  tab: r.tab ?? null,
});
const LIST = { project: undefined, tab: undefined };

test.describe("parsePortalRoute", () => {
  test("a bare URL opens the projects list", () => {
    expect(parsePortalRoute(raw({}))).toEqual(LIST);
  });

  test("a project opens on its Overview", () => {
    expect(parsePortalRoute(raw({ project: 5 }))).toEqual({
      project: 5,
      tab: "overview",
    });
  });

  test("each portal section opens", () => {
    for (const { tab } of PORTAL_TABS)
      expect(parsePortalRoute(raw({ project: 5, tab })).tab).toBe(tab);
  });

  test("the portal's sections, in order", () => {
    expect(PORTAL_TABS.map((t) => t.label)).toEqual([
      "Overview",
      "Milestones",
      "Tasks",
      "Files",
      "Status",
    ]);
  });

  test("a team-only section falls back to the projects list", () => {
    expect(parsePortalRoute(raw({ project: 5, tab: "risks" }))).toEqual(LIST);
    expect(parsePortalRoute(raw({ tab: "risks" }))).toEqual(LIST);
  });

  test("an unknown section falls back to the projects list", () => {
    expect(parsePortalRoute(raw({ project: 5, tab: "bogus" }))).toEqual(LIST);
  });

  test("a team screen falls back to the projects list", () => {
    for (const view of ["reports", "risks", "nonsense"])
      expect(parsePortalRoute(raw({ view, project: 5 }))).toEqual(LIST);
    expect(parsePortalRoute(raw({ view: "projects", project: 5 }))).toEqual({
      project: 5,
      tab: "overview",
    });
  });

  test("an id that cannot be a list item's opens the list", () => {
    for (const project of [0, -1, 1.5])
      expect(parsePortalRoute(raw({ project }))).toEqual(LIST);
  });
});
