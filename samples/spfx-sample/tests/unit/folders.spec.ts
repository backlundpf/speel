import { test, expect } from "@playwright/test";
import { relativeFolder } from "../../src/app/workspace/folders";

test.describe("relativeFolder", () => {
  test("a nested folder reads as its path below the library", () => {
    expect(relativeFolder("/sites/x/ProjectArtifacts/Specs/2026")).toBe(
      "Specs/2026",
    );
  });

  test("the library root reads as the top level", () => {
    expect(relativeFolder("/sites/x/ProjectArtifacts")).toBe("");
  });

  test("no folder reads as the top level", () => {
    expect(relativeFolder(null)).toBe("");
  });

  test("a library whose name only starts the same is not stripped", () => {
    expect(relativeFolder("/sites/x/ProjectArtifactsOld/x")).toBe(
      "/sites/x/ProjectArtifactsOld/x",
    );
  });
});
