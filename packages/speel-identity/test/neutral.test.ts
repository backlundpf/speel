import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

const SRC = new URL("../src/", import.meta.url);

/** One platform's words. A provider package may use them; this one serves any platform. */
const PLATFORM_WORDS =
  /SharePoint|PnP|OData|RoleTypeKind|BasePermissions|RoleDefinitionBindings|\bweb\b/i;

describe("the platform-neutral source", () => {
  // Comments count: an assumption about one platform tends to show there first.
  it("names no platform", () => {
    const files = readdirSync(SRC, {
      encoding: "utf8",
      recursive: true,
    }).filter((file) => file.endsWith(".ts"));
    expect(files).toContain("index.ts");

    const hits = files.flatMap((file) =>
      readFileSync(new URL(file, SRC), "utf8")
        .split("\n")
        .flatMap((line, i) =>
          PLATFORM_WORDS.test(line) ? [`${file}:${i + 1}: ${line.trim()}`] : [],
        ),
    );
    expect(hits).toEqual([]);
  });
});
