import { expect, test } from "../../fixtures/live.ts";

/** Written out, so that a case that stops being run is noticed. */
const CASES = 37;

test("SharePointProvider passes the provider conformance suite", async ({
  live,
  rest,
  scratch,
}) => {
  test.setTimeout(300_000);
  const lists = {
    items: scratch.title("conformance"),
    tags: scratch.title("conformance-tags"),
    documents: scratch.title("conformance-documents"),
  };
  await live.evaluate((lists) => speelLive.provisionConformance(lists), lists);
  for (const Title of ["first", "second"]) {
    await rest.post(`web/lists/getByTitle('${lists.tags}')/items`, { Title });
  }

  const { names, results } = await live.evaluate(
    (lists) => speelLive.runConformance(lists),
    lists,
  );

  expect(new Set(names).size).toBe(CASES);
  expect(results.map((result) => result.name)).toEqual(names);
  expect(results.filter((result) => !result.ok)).toEqual([]);
});
