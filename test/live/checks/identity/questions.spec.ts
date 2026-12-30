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

/** Every name a raw mask grants. The bit positions are PnPjs's, which speel's own table maps to. */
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
  const asked: string[] = [];
  live.on("request", (request) => {
    const path = decodeURIComponent(request.url()).split("/_api/")[1] ?? "";
    if (/effectivebasepermissions/i.test(path)) asked.push(path);
  });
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

  // An owner may do everything everywhere, so the answers alone could not tell these apart.
  expect(asked).toEqual([
    expect.stringMatching(/^web\/effective/i),
    expect.stringMatching(new RegExp(`${list.title}'\\)/effective`, "i")),
    expect.stringMatching(new RegExp(`items\\(${id}\\)/effective`, "i")),
  ]);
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

test("effectivePermissions() is right for somebody who may do only some things", async ({
  live,
  rest,
}) => {
  const { value: people } = await rest.get<{ value: { LoginName: string }[] }>(
    "web/siteusers?$filter=PrincipalType eq 1&$select=LoginName&$top=500",
  );
  let found: { login: string; expected: string[] } | undefined;
  for (const { LoginName: login } of people.slice(0, 25)) {
    const mask = await rest.get<{ High: string; Low: string }>(
      `web/getusereffectivepermissions(@u)?@u='${encodeURIComponent(login)}'`,
    );
    const expected = namesIn(mask);
    if (expected.length > 0 && !expected.includes("manageWeb")) {
      found = { login, expected };
      break;
    }
  }
  test.skip(
    found === undefined,
    "Everybody on this site may do everything or nothing, which cannot show a wrong name.",
  );

  const answer = await live.evaluate(async (login) => {
    const { identity } = speelLive.connect("unused");
    const { root } = speelLive.identity;
    return [
      ...(await identity.authorization.effectivePermissions(root(), login)),
    ].sort();
  }, found!.login);
  expect(answer).toEqual(found!.expected);
});
