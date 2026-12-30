import { expect, test } from "../../fixtures/live.ts";
import { listAt } from "../../fixtures/permissions.ts";
import { interceptBatches } from "../../helpers/batches.ts";
import { finding } from "../../helpers/finding.ts";

// When SharePoint's answer to a save is lost, PnPjs sends the save again, and SharePoint applies it
// again. This records what each kind of save then leaves behind and what the app is told. It judges
// neither: the README of @speel/pnpjs describes them, and this is where its facts come from.
test("what a save leaves behind when its first answer is lost", async ({
  live,
  rest,
  scratch,
}) => {
  const list = await scratch.list("resend");
  await scratch.rows(list, "to update", "to delete");
  const titles = async () => {
    const { value } = await rest.get<{ value: { Title: string }[] }>(
      `${listAt(list.title)}/items?$select=Title&$orderby=Id`,
    );
    return value.map(({ Title }) => Title);
  };
  const batches = await interceptBatches(live, (_, send) =>
    send === 1 ? "lose the answer" : "pass",
  );

  for (const kind of ["insert", "update", "delete"] as const) {
    const told = await live.evaluate(
      async ({ title, kind }) => {
        const { db, rows } = speelLive.connect(title);
        if (kind === "insert") {
          rows.add(
            Object.assign(new speelLive.Row(), { Title: "inserted once" }),
          );
        } else {
          const row = await rows
            .where((b) => b.Title.eq(`to ${kind}`))
            .firstOrDefaultAsync();
          if (kind === "update") row!.Title = "updated";
          else rows.remove(row!, { permanent: true });
        }
        return speelLive.outcome(db.saveChangesAsync());
      },
      { title: list.title, kind },
    );
    expect(batches.at(-1)?.sends, `${kind} was sent again`).toBe(2);
    finding(`${kind}, first answer lost`, { told, stored: await titles() });
  }
  expect(batches).toHaveLength(3);
});
