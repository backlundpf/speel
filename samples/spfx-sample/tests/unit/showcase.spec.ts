import { test, expect } from "@playwright/test";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { FEATURES } from "../../src/showcase/registry";

const sampleDir = path.resolve(__dirname, "../..");
const repoRoot = path.resolve(sampleDir, "../..");

/** Every .ts/.tsx file under `dir`, recursively. */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(name) ? [full] : [];
  });
}

test("every feature the app marks has a showcase entry", () => {
  const ids = new Set(FEATURES.map((f) => f.id));
  const marked = sourceFiles(path.join(sampleDir, "src/app")).flatMap((f) =>
    [...readFileSync(f, "utf8").matchAll(/data-feature="([^"]+)"/g)].map(
      (m) => m[1]!,
    ),
  );
  expect(marked.length).toBeGreaterThan(0);
  expect(marked.filter((id) => !ids.has(id))).toEqual([]);
});

test("every docs page the showcase links to exists", () => {
  const missing = FEATURES.flatMap((f) => f.docs).filter(
    (doc) => !existsSync(path.join(repoRoot, doc)),
  );
  expect(missing).toEqual([]);
});

test("showcase feature ids are unique", () => {
  const ids = FEATURES.map((f) => f.id);
  expect(new Set(ids).size).toBe(ids.length);
});

test("nothing outside the showcase imports it, except the tracker web part's entry", () => {
  const allowed = path.join(
    sampleDir,
    "src/webparts/projectDashboard/ProjectDashboardWebPart.ts",
  );
  const showcaseDir = path.join(sampleDir, "src/showcase");
  const offenders = sourceFiles(path.join(sampleDir, "src"))
    .filter((f) => !f.startsWith(showcaseDir + path.sep) && f !== allowed)
    .filter((f) =>
      // `from "…"`, a side-effect `import "…"`, `import("…")` and `require("…")` alike.
      /(?:from|import|require\()\s*\(?\s*["'][^"']*showcase/.test(
        readFileSync(f, "utf8"),
      ),
    )
    .map((f) => path.relative(sampleDir, f));
  expect(offenders).toEqual([]);
});
