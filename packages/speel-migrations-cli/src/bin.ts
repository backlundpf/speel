#!/usr/bin/env node
import { pathToFileURL } from "node:url";
import { realpathSync } from "node:fs";
import { main } from "./cli.js";

// Entry point only: the CLI lives in cli.ts, and nothing imports this module. A config
// the CLI loads may import @speel/migrations-cli; if the package index re-exported from
// here, a physical node_modules install would hand Node an ESM cycle with this
// still-evaluating entry (#156).
// realpathSync resolves the .bin symlink so argv[1] matches import.meta.url (the module's realpath).
// The __ran guard is a safeguard: a re-evaluated copy of this module must not run main() again.
const invokedPath = process.argv[1] ? realpathSync(process.argv[1]) : "";
const g = globalThis as { __speelMigrationsCliRan?: boolean };
if (
  import.meta.url === pathToFileURL(invokedPath).href &&
  !g.__speelMigrationsCliRan
) {
  g.__speelMigrationsCliRan = true;
  main(process.argv.slice(2)).catch((err: unknown) => {
    process.stderr.write(
      `${err instanceof Error ? err.message : String(err)}\n`,
    );
    process.exit(1);
  });
}
