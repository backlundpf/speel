import { expect, test } from "../fixtures/live.ts";

test("speel reads, writes and batches from inside a SharePoint page", async ({
  live,
  rest,
  scratch,
}) => {
  const list = await scratch.list("smoke");
  const batches: string[] = [];
  live.on("request", (request) => {
    if (/\/\$batch$/i.test(request.url())) batches.push(request.url());
  });

  const seen = await live.evaluate(async (title) => {
    const { db, rows } = speelLive.connect(title);
    for (const name of ["one", "two"]) {
      rows.add(Object.assign(new speelLive.Row(), { Title: name }));
    }
    await db.saveChangesAsync();
    return (await rows.toArrayAsync()).map((row) => row.Title);
  }, list.title);

  expect(seen).toEqual(["one", "two"]);
  expect(batches).toHaveLength(1);
  const stored = await rest.get<{ value: { Title: string }[] }>(
    `web/lists/getByTitle('${list.title}')/items?$select=Title`,
  );
  expect(stored.value.map((row) => row.Title)).toEqual(["one", "two"]);
});

test("the page refuses to change permissions on the web", async ({ live }) => {
  // SharePoint's scripts put their own `fetch` in place within seconds of the page
  // opening. Wait for that, since the guard has to hold afterwards too.
  await live.waitForTimeout(5_000);
  // Blocked here as well, so that a broken guard fails this check instead of changing the site.
  const escaped: string[] = [];
  await live.route(/\/\$batch$/i, (route) => {
    escaped.push(route.request().postData() ?? "");
    return route.abort();
  });
  const result = await live.evaluate((title) => {
    const { identity } = speelLive.connect(title);
    identity.permissions.for(speelLive.pnpjs.web()).resetInheritance();
    return speelLive.outcome(identity.saveChangesAsync());
  }, "unused");
  expect(result).toMatchObject({
    ok: false,
    applied: 0,
    failures: [{ message: expect.stringContaining("Refused to change") }],
  });
  expect(escaped).toEqual([]);
});
