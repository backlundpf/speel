import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Runs the built CLI from a PHYSICAL node_modules install, the shape a consumer's
// `npm install` produces. A workspace link hides ESM cycles between the running bin
// entry and the package index (#156), so the CLI's package.json and dist are copied
// into a throwaway project under the OS temp dir. Its dependencies are linked in from
// this repo's install. Requires `npm run build` first, like smoke.test.ts.
const packageRoot = fileURLToPath(new URL("..", import.meta.url));
const testDir = join(packageRoot, "test");

/** The installed directory of a dependency, from this package's or the workspace's node_modules. */
function dependencyDir(name: string): string {
  for (const modules of [
    join(packageRoot, "node_modules"),
    join(packageRoot, "..", "..", "node_modules"),
  ]) {
    const dir = join(modules, name);
    if (existsSync(join(dir, "package.json"))) return realpathSync(dir);
  }
  throw new Error(`Cannot find ${name} to link into the test project.`);
}

describe("speel-migrations installed from npm", () => {
  it("runs a config that imports the package by name", () => {
    const project = mkdtempSync(join(tmpdir(), "speel-migrations-installed-"));
    try {
      const modules = join(project, "node_modules");
      const installed = join(modules, "@speel", "migrations-cli");
      mkdirSync(installed, { recursive: true });
      cpSync(
        join(packageRoot, "package.json"),
        join(installed, "package.json"),
      );
      cpSync(join(packageRoot, "dist"), join(installed, "dist"), {
        recursive: true,
      });
      for (const name of [
        "@speel/core",
        "@speel/migrations",
        "jiti",
        "@swc/core",
      ]) {
        mkdirSync(dirname(join(modules, name)), { recursive: true });
        symlinkSync(dependencyDir(name), join(modules, name), "junction");
      }
      writeFileSync(
        join(project, "package.json"),
        '{"name":"installed-cli-fixture","private":true}\n',
      );
      // The smoke config imports ../fixture/AppContext.js; keep that layout.
      cpSync(join(testDir, "fixture"), join(project, "fixture"), {
        recursive: true,
      });
      const config = join(project, "app", "speel.migrations.config.ts");
      mkdirSync(dirname(config));
      cpSync(
        join(testDir, "smoke-fixture", "speel.migrations.config.ts"),
        config,
      );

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
