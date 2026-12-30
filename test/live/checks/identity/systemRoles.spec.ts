import { expect, test } from "../../fixtures/live.ts";
import { heldAt, itemAt, listAt, whoIs } from "../../fixtures/permissions.ts";
import { finding } from "../../helpers/finding.ts";

test("sharing an item puts a system role on what is above it, which the diff skips", async ({
  live,
  rest,
  scratch,
}) => {
  const list = await scratch.list("permissions", { unique: true });
  const group = await scratch.group("guests");
  const [id] = await scratch.rows(list, "shared");
  const { owners } = await whoIs(rest);
  const above = async () => ({
    list: (await heldAt(rest, listAt(list.title))).roles[group.id] ?? null,
    web: (await heldAt(rest, "web")).roles[group.id] ?? null,
  });
  expect(await above()).toEqual({ list: null, web: null });

  const reports = await live.evaluate(
    async ({ title, id, owners, guests }) => {
      const { identity: api, pnpjs } = speelLive;
      const { identity } = speelLive.connect(title);
      identity.permissions
        .for(pnpjs.itemIn(title, id))
        .breakInheritance({ copyExisting: false })
        .grant(owners, "Full Control")
        .grant(guests, "Read");
      await identity.saveChangesAsync();

      // What people granted on the list, which is everything but the system's own roles.
      const actual = await identity.permissions
        .for(pnpjs.list(title))
        .securable();
      const desired = {
        inherits: false,
        assignments: actual
          .RoleAssignments!.map(({ member, roles }) => ({
            member,
            roles: roles.filter((r) => !pnpjs.SYSTEM_ROLES.includes(r)),
          }))
          .filter(({ roles }) => roles.length > 0),
      };
      const report = (ignoreRoles: readonly string[]) => {
        const { status, differences } = api.diffSecurable(actual, desired, {
          ignoreRoles,
        });
        return { status, kinds: differences.map(({ kind }) => kind) };
      };
      return {
        skipping: report(pnpjs.SYSTEM_ROLES),
        counting: report([]),
        system: [...pnpjs.SYSTEM_ROLES],
      };
    },
    { title: list.title, id: id!, owners, guests: group.id },
  );

  const appeared = await above();
  finding("roles that appear above an item shared with a group", appeared);
  expect(appeared.list).not.toBeNull();
  expect(reports.system).toEqual(expect.arrayContaining(appeared.list!));
  if (appeared.web !== null) {
    expect(reports.system).toEqual(expect.arrayContaining(appeared.web));
  }
  expect(reports.skipping).toEqual({ status: "matches", kinds: [] });
  expect(reports.counting.status).toBe("drift");

  await rest.delete(itemAt(list.title, id!));
  finding("what is left above after the item is deleted", await above());
  await rest.post(`web/sitegroups/removebyid(${group.id})`);
  const after = await above();
  finding("what is left above after the group is deleted", after);
  expect(after).toEqual({ list: null, web: null });
});

// SharePoint could be expected to refuse this, since it manages the role itself. It does not.
test("SharePoint accepts a direct grant of Limited Access, alone or beside another", async ({
  live,
  rest,
  scratch,
}) => {
  const list = await scratch.list("permissions", { unique: true });
  const group = await scratch.group("readers");
  const ids = await scratch.rows(list, "system role", "system role and Read");
  const { owners } = await whoIs(rest);

  const result = await live.evaluate(
    async ({ title, ids, owners, readers }) => {
      const { identity } = speelLive.connect(title);
      const [, beside] = ids.map((id) =>
        identity.permissions
          .for(speelLive.pnpjs.itemIn(title, id))
          .breakInheritance({ copyExisting: false })
          .grant(owners, "Full Control")
          .grant(readers, "Limited Access"),
      );
      beside!.grant(readers, "Read");
      return speelLive.outcome(identity.saveChangesAsync());
    },
    { title: list.title, ids, owners, readers: group.id },
  );

  const held = await Promise.all(
    ids.map(async (id) => (await heldAt(rest, itemAt(list.title, id))).roles),
  );
  finding("granting Limited Access directly", {
    result,
    held: held.map((roles) => roles[group.id] ?? null),
  });
  expect(result).toEqual({ ok: true, value: { applied: 7 } });
  expect(held.map((roles) => roles[group.id])).toEqual([
    ["Limited Access"],
    ["Limited Access", "Read"],
  ]);
});
