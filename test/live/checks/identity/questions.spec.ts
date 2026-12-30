import { PermissionKind } from "@pnp/sp/security/types.js";
import { expect, test } from "../../fixtures/live.ts";
import { itemAt, listAt } from "../../fixtures/permissions.ts";

/** Identity's neutral names, and the SharePoint permission each stands for. */
const NEUTRAL = {
  read: "viewListItems",
  create: "addListItems",
  update: "editListItems",
  delete: "deleteListItems",
} as const;

/** Every name a raw mask grants, worked out from Microsoft's bit positions. */
function namesIn({ High, Low }: { High: string; Low: string }): string[] {
  const mask = (BigInt(High) << 32n) | BigInt(Low);
  const names = Object.entries(PermissionKind).flatMap(([name, position]) => {
    if (typeof position !== "number" || position < 1 || position > 64)
      return [];
    if ((mask & (1n << BigInt(position - 1))) === 0n) return [];
    return [name[0]!.toLowerCase() + name.slice(1)];
  });
  const neutral = Object.entries(NEUTRAL)
    .filter(([, platform]) => names.includes(platform))
    .map(([name]) => name);
  return [...names, ...neutral].sort();
}

test("effectivePermissions() matches the raw mask on the web, a list and an item", async ({
  live,
  rest,
  scratch,
}) => {
  const list = await scratch.list("permissions", { unique: true });
  const [id] = await scratch.rows(list, "asked about");
  const answers = await live.evaluate(
    async ({ title, id }) => {
      const { identity } = speelLive.connect(title);
      const { pnpjs } = speelLive;
      const ask = async (resource: ReturnType<typeof pnpjs.web>) =>
        [
          ...(await identity.authorization.effectivePermissions(resource)),
        ].sort();
      return [
        await ask(pnpjs.web()),
        await ask(pnpjs.list(title)),
        await ask(pnpjs.itemIn(title, id)),
      ];
    },
    { title: list.title, id: id! },
  );

  const paths = ["web", listAt(list.title), itemAt(list.title, id!)];
  for (const [i, path] of paths.entries()) {
    const mask = await rest.get<{ High: string; Low: string }>(
      `${path}/effectivebasepermissions`,
    );
    const expected = namesIn(mask);
    expect(expected).toContain("read");
    expect(answers[i], path).toEqual(expected);
  }
});
