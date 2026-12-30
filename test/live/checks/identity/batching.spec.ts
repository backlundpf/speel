import type { Page } from "@playwright/test";
import { expect, test } from "../../fixtures/live.ts";
import { heldAt, itemAt, listAt, whoIs } from "../../fixtures/permissions.ts";
import type { Rest } from "../../fixtures/rest.ts";
import { interceptBatches } from "../../helpers/batches.ts";
import { finding } from "../../helpers/finding.ts";

// PnPjs sends a request up to three times when its answer does not arrive. A lost request is
// therefore one of which every send is lost, which is what these checks do.
const EVERY_SEND = 3;

declare global {
  var stopSaving: AbortController;
}

/** Adds `count` rows through speel, in the page, before anything is intercepted. */
function addRows(live: Page, title: string, count: number): Promise<number[]> {
  return live.evaluate(
    async ({ title, count }) => {
      const { db, rows } = speelLive.connect(title);
      const added = Array.from({ length: count }, (_, i) =>
        Object.assign(new speelLive.Row(), { Title: `batched ${i + 1}` }),
      );
      for (const row of added) rows.add(row);
      await db.saveChangesAsync();
      return added.map((row) => row.Id!);
    },
    { title, count },
  );
}

/** In one save, gives every row permissions of its own: a break and a grant each. */
function breakAndGrant(
  live: Page,
  options: { title: string; ids: number[]; owners: number },
) {
  return live.evaluate(async ({ title, ids, owners }) => {
    const { identity } = speelLive.connect(title);
    for (const id of ids) {
      identity.permissions
        .for(speelLive.pnpjs.itemIn(title, id))
        .breakInheritance({ copyExisting: false })
        .grant(owners, "Full Control");
    }
    return speelLive.outcome(identity.saveChangesAsync());
  }, options);
}

/** Which of the rows SharePoint says have permissions of their own, in order. */
async function uniqueRows(
  rest: Rest,
  title: string,
  ids: number[],
): Promise<number[]> {
  const { value } = await rest.get<{
    value: { Id: number; HasUniqueRoleAssignments: boolean }[];
  }>(
    `${listAt(title)}/items?$select=Id,HasUniqueRoleAssignments&$filter=Id ge ${ids[0]} and Id le ${ids.at(-1)}&$top=500`,
  );
  return value
    .filter((row) => row.HasUniqueRoleAssignments)
    .map((row) => row.Id)
    .sort((a, b) => a - b);
}

function countOutcomes(failures: { outcome: string }[] | undefined) {
  const counts: Record<string, number> = {};
  for (const { outcome } of failures ?? []) {
    counts[outcome] = (counts[outcome] ?? 0) + 1;
  }
  return counts;
}

test("120 operations go out as two batches, in order, and all apply", async ({
  live,
  rest,
  scratch,
}) => {
  const { title } = await scratch.list("bulk", { unique: true });
  const { owners } = await whoIs(rest);
  const ids = await addRows(live, title, 60);
  const batches = await interceptBatches(live, () => "pass");

  const result = await breakAndGrant(live, { title, ids, owners });

  expect(result).toEqual({ ok: true, value: { applied: 120 } });
  expect(batches.map((b) => b.operations.length)).toEqual([100, 20]);
  const sent = batches.flatMap((b) => b.operations);
  for (const [i, id] of ids.entries()) {
    expect(sent[i * 2]).toMatch(
      new RegExp(`items\\(${id}\\)/breakroleinheritance`, "i"),
    );
    expect(sent[i * 2 + 1]).toMatch(
      new RegExp(`items\\(${id}\\)/roleassignments/addroleassignment`, "i"),
    );
  }
  expect(await uniqueRows(rest, title, ids)).toEqual(ids);
  const last = await heldAt(rest, itemAt(title, ids.at(-1)!));
  expect(last.roles[owners]).toEqual(["Full Control"]);
});

test("a batch that never gets through is unknown, and nothing follows it", async ({
  live,
  rest,
  scratch,
}) => {
  const { title } = await scratch.list("bulk", { unique: true });
  const { owners } = await whoIs(rest);
  const ids = await addRows(live, title, 101);
  const batches = await interceptBatches(live, (batch) =>
    batch === 2 ? "block" : "pass",
  );

  const result = await breakAndGrant(live, { title, ids, owners });

  expect(result).toMatchObject({
    ok: false,
    name: "IdentitySaveException",
    applied: 100,
  });
  expect(countOutcomes(!result.ok ? result.failures : [])).toEqual({
    unknown: 100,
    notSent: 2,
  });
  // The third batch, the last two operations, was never sent.
  expect(batches.map((b) => [b.operations.length, b.sends])).toEqual([
    [100, 1],
    [100, EVERY_SEND],
  ]);
  expect(await uniqueRows(rest, title, ids)).toEqual(ids.slice(0, 50));
});

test("a batch that applied but whose every answer is lost is unknown too", async ({
  live,
  rest,
  scratch,
}) => {
  const { title } = await scratch.list("bulk", { unique: true });
  const { owners } = await whoIs(rest);
  const ids = await addRows(live, title, 60);
  const batches = await interceptBatches(live, (batch) =>
    batch === 2 ? "lose the answer" : "pass",
  );

  const result = await breakAndGrant(live, { title, ids, owners });

  expect(result).toMatchObject({ ok: false, applied: 100 });
  expect(countOutcomes(!result.ok ? result.failures : [])).toEqual({
    unknown: 20,
  });
  expect(batches.map((b) => b.sends)).toEqual([1, EVERY_SEND]);
  // Why it is not called failed: every one of them applied.
  expect(await uniqueRows(rest, title, ids)).toEqual(ids);
});

test("when only the first answer is lost, PnPjs's second send saves it", async ({
  live,
  rest,
  scratch,
}) => {
  const { title } = await scratch.list("bulk", { unique: true });
  const { owners, me } = await whoIs(rest);
  const ids = await addRows(live, title, 2);
  const batches = await interceptBatches(live, (_, send) =>
    send === 1 ? "lose the answer" : "pass",
  );

  const result = await breakAndGrant(live, { title, ids, owners });

  expect(result).toEqual({ ok: true, value: { applied: 4 } });
  expect(batches.map((b) => b.sends)).toEqual([2]);
  for (const id of ids) {
    // Applied twice, and the same as if once. The caller's role is the one a break leaves.
    expect(await heldAt(rest, itemAt(title, id))).toEqual({
      unique: true,
      roles: { [owners]: ["Full Control"], [me]: ["Full Control"] },
    });
  }
});

test("a save that SharePoint throttles waits as told, then applies", async ({
  live,
  rest,
  scratch,
}) => {
  const { title } = await scratch.list("bulk", { unique: true });
  const { owners } = await whoIs(rest);
  const ids = await addRows(live, title, 2);
  const sentAt: number[] = [];
  const batches = await interceptBatches(live, (_, send) => {
    sentAt.push(Date.now());
    return send === 1 ? { retryAfter: 2 } : "pass";
  });

  const result = await breakAndGrant(live, { title, ids, owners });

  expect(result).toEqual({ ok: true, value: { applied: 4 } });
  expect(batches.map((b) => b.sends)).toEqual([2]);
  expect(sentAt[1]! - sentAt[0]!).toBeGreaterThanOrEqual(2_000);
  expect(await uniqueRows(rest, title, ids)).toEqual(ids);
});

test("an abort between two batches keeps the rest pending", async ({
  live,
  rest,
  scratch,
}) => {
  const { title } = await scratch.list("bulk", { unique: true });
  const { owners } = await whoIs(rest);
  const ids = await addRows(live, title, 60);
  const batches = await interceptBatches(live, (batch) =>
    batch === 1
      ? { beforeAnswer: () => live.evaluate(() => stopSaving.abort()) }
      : "pass",
  );

  const seen = await live.evaluate(
    async ({ title, ids, owners }) => {
      const { identity } = speelLive.connect(title);
      for (const id of ids) {
        identity.permissions
          .for(speelLive.pnpjs.itemIn(title, id))
          .breakInheritance({ copyExisting: false })
          .grant(owners, "Full Control");
      }
      globalThis.stopSaving = new AbortController();
      const { signal } = globalThis.stopSaving;
      const aborted = await speelLive.outcome(
        identity.saveChangesAsync({ signal }),
      );
      return { aborted, pending: identity.pendingChanges.length };
    },
    { title, ids, owners },
  );

  expect(seen).toMatchObject({
    aborted: { ok: false, name: "SaveAbortedException" },
    pending: 20,
  });
  expect(batches.map((b) => [b.operations.length, b.sends])).toEqual([
    [100, 1],
  ]);
  expect(await uniqueRows(rest, title, ids)).toEqual(ids.slice(0, 50));
});

test("the other operations end up right when their first answer is lost", async ({
  live,
  rest,
  scratch,
}) => {
  const { title } = await scratch.list("bulk", { unique: true });
  const group = await scratch.group("resent");
  const { owners, me } = await whoIs(rest);
  const ids = await addRows(live, title, 2);
  await breakAndGrant(live, { title, ids, owners });
  const batches = await interceptBatches(live, (_, send) =>
    send === 1 ? "lose the answer" : "pass",
  );

  const [revoked, reset] = ids as [number, number];
  const told = await live.evaluate(
    async ({ title, revoked, reset, me, groupId }) => {
      const { itemIn } = speelLive.pnpjs;
      const { identity } = speelLive.connect(title);
      const save = () => speelLive.outcome(identity.saveChangesAsync());
      identity.permissions
        .for(itemIn(title, revoked))
        .revoke(me, "Full Control");
      const revoke = await save();
      identity.permissions.for(itemIn(title, reset)).resetInheritance();
      const resetInheritance = await save();
      identity.groups.addMember(groupId);
      const addMember = await save();
      const joined = await identity.groups.isMember(groupId);
      identity.groups.removeMember(groupId);
      const removeMember = await save();
      return { revoke, resetInheritance, addMember, removeMember, joined };
    },
    { title, revoked, reset, me, groupId: group.id },
  );

  finding("what the app is told when a first answer is lost", told);
  expect(batches.map((b) => b.sends)).toEqual([2, 2, 2, 2]);
  expect((await heldAt(rest, itemAt(title, revoked))).roles).toEqual({
    [owners]: ["Full Control"],
  });
  expect((await heldAt(rest, itemAt(title, reset))).unique).toBe(false);
  expect(told.joined).toBe(true);
  const members = await rest.get<{ value: unknown[] }>(
    `web/sitegroups/getById(${group.id})/users?$select=Id`,
  );
  expect(members.value).toEqual([]);
});
