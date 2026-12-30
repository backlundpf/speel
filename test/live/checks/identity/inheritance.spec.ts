import { expect, test } from "../../fixtures/live.ts";
import { heldAt, itemAt, listAt } from "../../fixtures/permissions.ts";
import { finding } from "../../helpers/finding.ts";

// These lists inherit from the web, because breaking one that is already unique may do nothing.
// So they must never see a grant: it would land on the web.
for (const resetDescendants of [true, false]) {
  test(`breaking a list with resetDescendants: ${resetDescendants} ${resetDescendants ? "makes" : "does not make"} its items inherit again`, async ({
    live,
    rest,
    scratch,
  }) => {
    const list = await scratch.list(`reset-${resetDescendants}`);
    const [id] = await scratch.rows(list, "had its own permissions");
    const item = itemAt(list.title, id!);
    const breakItem = () =>
      rest.post(`${item}/breakroleinheritance(copyRoleAssignments=true)`);
    const breakList = () =>
      live.evaluate(
        async ({ title, resetDescendants }) => {
          const { identity } = speelLive.connect(title);
          identity.permissions
            .for(speelLive.pnpjs.list(title))
            .breakInheritance({ copyExisting: true, resetDescendants });
          return identity.saveChangesAsync();
        },
        { title: list.title, resetDescendants },
      );

    await breakItem();
    expect((await heldAt(rest, item)).unique).toBe(true);
    expect((await heldAt(rest, listAt(list.title))).unique).toBe(false);

    expect(await breakList()).toEqual({ applied: 1 });

    expect((await heldAt(rest, listAt(list.title))).unique).toBe(true);
    expect((await heldAt(rest, item)).unique).toBe(!resetDescendants);

    if (resetDescendants) {
      await breakItem();
      await breakList();
      finding("resetDescendants on a list that is already unique", {
        itemInheritsAgain: !(await heldAt(rest, item)).unique,
      });
    }
  });
}
