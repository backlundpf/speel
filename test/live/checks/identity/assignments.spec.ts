import { expect, test } from "../../fixtures/live.ts";
import { heldAt, itemAt, listAt } from "../../fixtures/permissions.ts";
import { finding } from "../../helpers/finding.ts";

test("expanding RoleAssignments is one request, and agrees with securable() and REST", async ({
  live,
  rest,
  scratch,
}) => {
  const list = await scratch.list("permissions", { unique: true });
  const group = await scratch.group("readers");
  const [inheriting, unique] = await scratch.rows(list, "inherits", "unique");
  const uniqueAt = itemAt(list.title, unique!);
  await rest.post(`${uniqueAt}/breakroleinheritance(copyRoleAssignments=true)`);
  const read = await rest.get<{ Id: number }>(
    "web/roledefinitions/getByType(2)",
  );
  await rest.post(
    `${uniqueAt}/roleassignments/addroleassignment(principalid=${group.id},roledefid=${read.Id})`,
  );

  const requests: string[] = [];
  live.on("request", (request) => {
    const url = decodeURIComponent(request.url());
    if (/\/_api\/(?!contextinfo)/i.test(url)) requests.push(url);
  });
  const expand = () =>
    live.evaluate(
      async ({ title, ids }) => {
        const { rows } = speelLive.connect(title);
        const read = await rows
          .where((b) => b.Id.in(ids))
          .expand((x) => x.RoleAssignments)
          .toArrayAsync();
        return Object.fromEntries(
          read.map((row) => [row.Id, speelLive.held(row)]),
        );
      },
      { title: list.title, ids: [inheriting!, unique!] },
    );
  const expanded = await expand();
  // Counting every request, so that one more in a $batch would show.
  expect(requests).toEqual([expect.stringContaining(list.title)]);

  for (const id of [inheriting!, unique!]) {
    const own = await live.evaluate(
      async ({ title, id }) => {
        const { identity } = speelLive.connect(title);
        return speelLive.held(
          await identity.permissions
            .for(speelLive.pnpjs.itemIn(title, id))
            .securable(),
        );
      },
      { title: list.title, id },
    );
    const stored = await heldAt(rest, itemAt(list.title, id));
    expect(expanded[id]).toEqual(stored);
    expect(own).toEqual(stored);
    expect(stored.unique).toBe(id === unique);
  }

  // Change the item behind the browser's back, and ask the same question again.
  await rest.post(
    `${uniqueAt}/roleassignments/removeroleassignment(principalid=${group.id},roledefid=${read.Id})`,
  );
  const again = await expand();
  finding("an expand right after a permission change is stale", {
    stale: group.id in again[unique!]!.roles,
  });
});

test("assignments() on the root and on a list match REST", async ({
  live,
  rest,
  scratch,
}) => {
  const list = await scratch.list("permissions", { unique: true });
  const seen = await live.evaluate(async (title) => {
    const { identity } = speelLive.connect(title);
    const { identity: api, pnpjs, rolesOf } = speelLive;
    return {
      root: rolesOf(await identity.permissions.for(api.root()).assignments()),
      list: rolesOf(
        await identity.permissions.for(pnpjs.list(title)).assignments(),
      ),
    };
  }, list.title);
  expect(seen.root).toEqual((await heldAt(rest, "web")).roles);
  expect(seen.list).toEqual((await heldAt(rest, listAt(list.title))).roles);
});

test("a type bound to its list by id asks about, and changes, that list", async ({
  live,
  rest,
  scratch,
}) => {
  const list = await scratch.list("by-id", { unique: true });
  const group = await scratch.group("readers");
  const asked: string[] = [];
  live.on("request", (request) => {
    if (/effectivebasepermissions/i.test(request.url()))
      asked.push(request.url());
  });

  const allowed = await live.evaluate(
    async ({ id, groupId }) => {
      const { identity } = speelLive.connect({ id });
      const may = await identity.authorization.hasPermission(
        "manageLists",
        speelLive.Row,
      );
      identity.permissions.for(speelLive.Row).grant(groupId, "Read");
      await identity.saveChangesAsync();
      return may;
    },
    { id: list.id, groupId: group.id },
  );

  expect(allowed).toBe(true);
  expect(asked).toHaveLength(1);
  expect(decodeURIComponent(asked[0]!).toLowerCase()).toContain(
    list.id.toLowerCase(),
  );
  const stored = await heldAt(rest, listAt(list.title));
  expect(stored.roles[group.id]).toEqual(["Read"]);
});
