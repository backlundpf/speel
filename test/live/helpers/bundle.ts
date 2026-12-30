import path from "node:path";
import { build } from "esbuild";

let built: Promise<string> | undefined;

/** The page's side of the checks as one script, built once per run. */
export function bundle(): Promise<string> {
  built ??= build({
    entryPoints: [path.resolve(import.meta.dirname, "../browser/index.ts")],
    bundle: true,
    write: false,
    format: "iife",
    platform: "browser",
    // Low enough that the entities' decorators are compiled away; no browser runs them yet.
    target: "es2022",
    logLevel: "silent",
  }).then(({ outputFiles }) => outputFiles[0]!.text);
  return built;
}
