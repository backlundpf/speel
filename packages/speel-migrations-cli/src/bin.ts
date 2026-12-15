#!/usr/bin/env node
import { pathToFileURL } from "node:url";
import { realpathSync } from "node:fs";
import { main } from "./cli.js";

export { main, parseArgs } from "./cli.js";
export type { ParsedArgs } from "./cli.js";

// Entry point (ignored by unit tests, which import parseArgs/main directly).
// realpathSync resolves the .bin symlink so argv[1] matches import.meta.url (the module's realpath).
// The implementation lives in cli.ts so the package entry point does not import this
// running module; importing the package from a config loaded by the CLI must not create
// an ESM cycle with the entry module (especially from a physical node_modules install).
// The __ran guard remains as protection against a re-evaluated copy of this entry.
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
