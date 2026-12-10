import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { bundle } from "../layout/harness";

const FONTS = path.resolve(
  __dirname,
  "../../node_modules/@fluentui/font-icons-mdl2/fonts",
);

/** The app's offline origin. Everything else is refused, so nothing leaves the page. */
export const APP_ORIGIN = "http://app.test";

let cached: Promise<{ js: string; css: string }> | undefined;
/** One bundle per worker: the fixture never changes between tests. */
const assets = (): Promise<{ js: string; css: string }> =>
  (cached ??= bundle(path.join(__dirname, "appFixture.tsx")).then((js) => ({
    js,
    // Built by `tailwind:build`, which `test:app` runs first.
    css: readFileSync(
      path.resolve(__dirname, "../../lib/styles/speel-shadcn.css"),
      "utf8",
    ),
  })));

/**
 * Opens the tracker app — `appFixture.tsx`, the real app over in-memory providers — at
 * `APP_ORIGIN/` + `search`, and waits until it has rendered. A real URL (not
 * `about:blank`) so the app's URL state reads and writes the way it does in SharePoint.
 */
export async function openApp(page: Page, search: string): Promise<void> {
  const { js, css } = await assets();
  const crashed = new Promise<Error>((resolve) =>
    page.once("pageerror", resolve),
  );
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== APP_ORIGIN) return route.abort();
    if (url.pathname === "/app.js")
      return route.fulfill({ contentType: "text/javascript", body: js });
    if (url.pathname === "/app.css")
      return route.fulfill({ contentType: "text/css", body: css });
    // Fluent's icon font, as SharePoint provides it (`initializeIcons("/fonts/")`).
    if (url.pathname.startsWith("/fonts/"))
      return route.fulfill({
        path: path.join(FONTS, path.basename(url.pathname)),
      });
    return route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><html><head><link rel="stylesheet" href="/app.css"></head><body style="margin:0"><div id="root"></div><script src="/app.js"></script></body></html>',
    });
  });
  await page.goto(`${APP_ORIGIN}/${search}`);
  const error = await Promise.race([
    page
      .waitForFunction(() => document.body.dataset["ready"] === "1")
      .then(() => undefined),
    crashed,
  ]);
  if (error) throw new Error(`The app threw: ${error.stack ?? error.message}`);
}

/**
 * How many entries the app has added to the session history since its document loaded.
 * The baseline is read by an init script — before the app's first render — so a link the
 * app rewrites on arrival counts too. Call `trackHistory` before `openApp`.
 */
export async function trackHistory(page: Page): Promise<void> {
  await page.addInitScript(() => {
    (window as unknown as { __history0: number }).__history0 = history.length;
  });
}
export const historyAdded = (page: Page): Promise<number> =>
  page.evaluate(
    () =>
      history.length - (window as unknown as { __history0: number }).__history0,
  );

/**
 * Whether the app's context holds unsaved changes, property edits included: `hasChanges()`
 * alone sees adds and removes, but an edited property only once changes are detected.
 */
export const pending = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    const t = (
      window as unknown as {
        __ctx: {
          changeTracker: { detectChanges(): void; hasChanges(): boolean };
        };
      }
    ).__ctx.changeTracker;
    t.detectChanges();
    return t.hasChanges();
  });
