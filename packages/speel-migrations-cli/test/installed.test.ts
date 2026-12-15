import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Runs the published files from a physical node_modules layout, like a consumer's
// npm install. A workspace link does not reproduce ESM loader cycles between the
// running bin entry and the package index, so this test copies package.json and
// dist into a temporary project's node_modules instead.
const packageRoot = fileURLToPath(new URL("..", import.meta.url));
const testDir = dirname(fileURLToPath(import.meta.url));
const fixtureConfig = join(
  testDir,
  "smoke-fixture",
  "speel.migrations.config.ts",
);

describe("speel-migrations installed layout", () => {
  it("runs a config that imports the package by name", () => {
    const project = mkdtempSync(join(testDir, ".installed-"));
    try {
      const installed = join(
        project,
        "node_modules",
        "@speel",
        "migrations-cli",
      );
      mkdirSync(installed, { recursive: true });
      cpSync(
        join(packageRoot, "package.json"),
        join(installed, "package.json"),
      );
      cpSync(join(packageRoot, "dist"), join(installed, "dist"), {
        recursive: true,
      });
      writeFileSync(
        join(project, "package.json"),
        '{"name":"installed-cli-fixture","private":true}\n',
      );
      const config = join(project, "speel.migrations.config.ts");
      cpSync(fixtureConfig, config);

      const out = execFileSync(
        process.execPath,
        [join(installed, "dist", "bin.js"), "list", "--config", config],
        { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], cwd: project },
      );
      expect(out).toContain("0 migration(s)");
      expect(out).toContain("Model has un-generated changes");
    } finally {
      rmSync(project, { recursive: true, force: true });
    }
  }, 30_000);
});
