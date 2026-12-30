import { existsSync, mkdirSync } from "node:fs";
import path from "node:path";
import {
  test as base,
  devices,
  type APIRequestContext,
  type Browser,
} from "@playwright/test";
import { withoutCallLog } from "../helpers/callLog.ts";
import { loadConfig, type LiveConfig, type Role } from "../helpers/env.ts";
import { MicrosoftSignInPage } from "../pages/microsoftSignIn.page.ts";

/** A page every site has. The site's root may have no home page to land on. */
export const LANDING = "/_layouts/15/viewlsts.aspx";

const AUTH_DIR = path.resolve(import.meta.dirname, "../.auth");

/** Being on the site is not enough: with an expired session its pages still open. */
async function isSignedIn(
  request: APIRequestContext,
  siteUrl: string,
): Promise<boolean> {
  const response = await withoutCallLog("Asking who is signed in", () =>
    request.get(`${siteUrl}/_api/web/currentuser`, {
      headers: { Accept: "application/json;odata=nometadata" },
      maxRedirects: 0,
    }),
  );
  return response.status() === 200;
}

/** The saved session's file, signing in first when it is missing or no longer good. */
async function ensureSession(
  browser: Browser,
  { siteUrl, user }: LiveConfig,
  role: Role,
): Promise<string> {
  const file = path.join(AUTH_DIR, `${role}.json`);
  if (existsSync(file)) {
    const saved = await browser.newContext({ storageState: file });
    const good = await isSignedIn(saved.request, siteUrl);
    await saved.close();
    if (good) return file;
  }

  // Desktop Chrome, because Microsoft gives headless Chrome's own user agent a different sign-in.
  const context = await browser.newContext(devices["Desktop Chrome"]);
  const page = await context.newPage();
  try {
    await new MicrosoftSignInPage(page, siteUrl + LANDING).signIn(user);
    if (!(await isSignedIn(context.request, siteUrl))) {
      throw new Error(
        "Sign-in finished, but SharePoint still refuses the session.",
      );
    }
    mkdirSync(AUTH_DIR, { recursive: true, mode: 0o700 });
    await context.storageState({ path: file });
    return file;
  } catch (error) {
    // What Microsoft showed. It stays in a git-ignored folder; the account may be visible in it.
    const shot = path.resolve(AUTH_DIR, "../test-results/sign-in-failed.png");
    await page.screenshot({ path: shot, fullPage: true }).catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}

interface WorkerFixtures {
  config: LiveConfig;
  /** Path of the signed-in storage state. */
  session: string;
}

export const test = base.extend<object, WorkerFixtures>({
  config: [
    async ({}, use) => {
      await use(loadConfig());
    },
    { scope: "worker" },
  ],
  session: [
    async ({ browser, config }, use) => {
      await use(await ensureSession(browser, config, "owner"));
    },
    { scope: "worker", timeout: 180_000 },
  ],
  storageState: ({ session }, use) => use(session),
});

export { expect } from "@playwright/test";
