import { expect, test } from "../../fixtures/live.ts";
import { heldAt, itemAt, listAt, whoIs } from "../../fixtures/permissions.ts";
import { finding } from "../../helpers/finding.ts";

test("applySecurables leaves an inheriting item with exactly the plan", async ({
  live,
  rest,
  scratch,
}) => {
  const list = await scratch.list("reconcile", { unique: true });
  const group = await scratch.group("readers");
  const [id] = await scratch.rows(list, "reconciled");
  const { owners, me } = await whoIs(rest);
  const callerAbove = async () => ({
    list: (await heldAt(rest, listAt(list.title))).roles[me] ?? null,
    web: (await heldAt(rest, "web")).roles[me] ?? null,
  });
  const above = { before: await callerAbove() };

  const seen = await live.evaluate(
    async ({ title, id, owners, readers }) => {
      const { identity: api, pnpjs, connect } = speelLive;
      const { identity } = connect(title);
      const resource = pnpjs.itemIn(title, id);
      const options = { ignoreRoles: pnpjs.SYSTEM_ROLES };
      const member = async (groupId: number) =>
        (await identity.groups.get(groupId))!;
      const desired = {
        inherits: false,
        assignments: [
          { member: await member(owners), roles: ["Full Control"] },
          { member: await member(readers), roles: ["Read"] },
        ],
      };
      const securable = () => identity.permissions.for(resource).securable();
      const before = await securable();
      const plan = api.planOperations(before, desired, options);
      const [result] = await api.applySecurables(identity, [
        { resource, plan },
      ]);
      const after = await securable();
      return {
        wasUnique: before.HasUniqueRoleAssignments,
        plan: plan.map((op) => op.kind),
        result,
        report: api.diffSecurable(after, desired, options),
        next: api.planOperations(after, desired, options),
      };
    },
    { title: list.title, id: id!, owners, readers: group.id },
  );

  finding("what the caller holds above the item, before and after", {
    ...above,
    after: await callerAbove(),
  });
  expect(seen.wasUnique).toBe(false);
  expect(seen.plan).toEqual(["break", "grant", "grant"]);
  // The three planned, and the revoke of what the break gave the caller.
  expect(seen.result).toEqual({ ok: true, applied: 4 });
  const stored = await heldAt(rest, itemAt(list.title, id!));
  expect(stored).toEqual({
    unique: true,
    roles: { [owners]: ["Full Control"], [group.id]: ["Read"] },
  });
  expect(stored.roles).not.toHaveProperty(String(me));
  expect(seen.report).toMatchObject({ status: "matches", differences: [] });
  expect(seen.next).toEqual([]);
});
