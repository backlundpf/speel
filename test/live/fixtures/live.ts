import type { Page } from "@playwright/test";
import { bundle } from "../helpers/bundle.ts";
import { Rest } from "./rest.ts";
import { Scratch } from "./scratch.ts";
import { LANDING, test as signedIn } from "./session.ts";

interface TestFixtures {
  /** A SharePoint page with `speelLive` in it. Every check gets its own. */
  live: Page;
}

interface WorkerFixtures {
  rest: Rest;
  /** The site is swept before the first use and after the last, also when a check fails. */
  scratch: Scratch;
}

export const test = signedIn.extend<TestFixtures, WorkerFixtures>({
  rest: [
    async ({ playwright, config, session }, use) => {
      const request = await playwright.request.newContext({
        storageState: session,
      });
      await use(new Rest(request, config.siteUrl));
      await request.dispose();
    },
    { scope: "worker" },
  ],
  scratch: [
    async ({ rest }, use) => {
      const scratch = new Scratch(rest);
      // An old leftover that will not go is no reason not to run. The last sweep reports it.
      await scratch
        .sweep()
        .catch((error: Error) => console.log(`  ${error.message}`));
      await use(scratch);
      await scratch.sweep();
    },
    // Long, because a throttled site can ask for minutes of waiting.
    { scope: "worker", timeout: 900_000 },
  ],
  live: async ({ page, config }, use) => {
    await page.goto(config.siteUrl + LANDING, {
      waitUntil: "domcontentloaded",
    });
    await page.waitForFunction(() => "_spPageContextInfo" in globalThis);
    await page.addScriptTag({ content: await bundle() });
    await use(page);
  },
});

export { expect } from "@playwright/test";
