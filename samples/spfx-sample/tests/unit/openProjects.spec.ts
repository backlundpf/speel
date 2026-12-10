import { test, expect } from "@playwright/test";
import { isOpenProject } from "../../src/app/projects/openProjects";

test("Planning, Active and On Hold projects are open", () => {
  for (const s of ["Planning", "Active", "On Hold"])
    expect(isOpenProject(s)).toBe(true);
});

test("Complete, missing and unknown statuses are not open", () => {
  for (const s of ["Complete", null, undefined, "Bogus"])
    expect(isOpenProject(s)).toBe(false);
});
