import { expect, LANDING, test } from "../fixtures/session.ts";

test("the account is signed in to the site", async ({ page, config }) => {
  await page.goto(config.siteUrl + LANDING, { waitUntil: "domcontentloaded" });
  const status = await page.evaluate(
    async (url) => (await fetch(url, { cache: "no-store" })).status,
    `${config.siteUrl}/_api/web/currentuser`,
  );
  expect(status).toBe(200);
});
