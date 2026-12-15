import { loadConfig, loadModel } from "./config.js";
import { runAdd } from "./commands/add.js";
import { runList } from "./commands/list.js";
import { runRemove } from "./commands/remove.js";

export interface ParsedArgs {
  command: "add" | "list" | "remove";
  name?: string;
  config: string;
}

export function parseArgs(argv: string[]): ParsedArgs {
  const [command, ...rest] = argv;
  if (command !== "add" && command !== "list" && command !== "remove") {
    throw new Error(
      `Unknown command '${command ?? ""}'. Use: add <Name> | list | remove.`,
    );
  }
  let config = "speel.migrations.config.ts";
  const positional: string[] = [];
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === "--config") {
      config = rest[++i] ?? config;
    } else positional.push(rest[i]!);
  }
  if (command === "add" && !positional[0])
    throw new Error(
      "`add` requires a migration name: speel-migrations add <Name>.",
    );
  return command === "add"
    ? { command, name: positional[0]!, config }
    : { command, config };
}

export async function main(argv: string[]): Promise<void> {
  const args = parseArgs(argv);
  const cfg = await loadConfig(args.config);
  const getModel = () => loadModel(cfg);
  if (args.command === "add") {
    const id = await runAdd(args.name!, cfg, getModel);
    process.stdout.write(`Created migration ${id}\n`);
  } else if (args.command === "list") {
    const { migrations, drift } = runList(cfg, getModel);
    process.stdout.write(
      `${migrations.length} migration(s):\n${migrations.map((m) => `  ${m}`).join("\n")}\n`,
    );
    process.stdout.write(
      drift
        ? "Model has un-generated changes (run `add`).\n"
        : "Snapshot is up to date.\n",
    );
  } else {
    const removed = await runRemove(cfg);
    process.stdout.write(
      removed ? `Removed migration ${removed}\n` : "No migrations to remove.\n",
    );
  }
}
