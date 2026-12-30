// `npm run test:live [-- <Playwright arguments>]`. Builds the packages the checks load, then runs
// Playwright with the site, the account and the secrets removed from everything it prints.
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import path from "node:path";
import { config as loadDotenv } from "dotenv";
import { refusedArgument } from "./helpers/args.ts";
import { loadConfig } from "./helpers/env.ts";
import { redactLines, secretsOf, type Secret } from "./helpers/redact.ts";

const here = import.meta.dirname;
const root = path.resolve(here, "../..");

/** In dependency order. The checks import the built packages, as an app does. */
const PACKAGES = ["core", "identity", "migrations", "pnpjs"];

function readSecrets(): Secret[] {
  loadDotenv({
    path: process.env.DOTENV_CONFIG_PATH ?? path.join(here, ".env"),
    quiet: true,
  });
  return secretsOf(loadConfig());
}

function build(): void {
  for (const name of PACKAGES) {
    const { status } = spawnSync(
      "npm",
      ["run", "--silent", "build", "-w", `@speel/${name}`],
      { cwd: root, stdio: "inherit" },
    );
    if (status !== 0) throw new Error(`@speel/${name} did not build.`);
  }
}

async function runPlaywright(secrets: readonly Secret[]): Promise<number> {
  const cli = path.join(root, "node_modules/@playwright/test/cli.js");
  const child = spawn(
    process.execPath,
    [cli, "test", "--config", here, ...process.argv.slice(2)],
    {
      cwd: here,
      env: { ...process.env, SPEEL_LIVE: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  child.stdout.pipe(redactLines(secrets)).pipe(process.stdout);
  child.stderr.pipe(redactLines(secrets)).pipe(process.stderr);
  // Ctrl-C reaches Playwright too, which then tears down. Wait for it.
  process.on("SIGINT", () => {});
  const [code] = (await once(child, "close")) as [number | null];
  return code ?? 1;
}

try {
  const refused = refusedArgument(process.argv.slice(2));
  if (refused !== null) {
    throw new Error(
      `${refused} is not allowed here: see "What it prints and keeps" in test/live/README.md.`,
    );
  }
  const secrets = readSecrets();
  build();
  process.exitCode = await runPlaywright(secrets);
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
}
