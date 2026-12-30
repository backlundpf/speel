import { defineConfig, devices } from "@playwright/test";

// The runner redacts what Playwright prints. Started any other way, it would print the site.
if (!process.env.SPEEL_LIVE) {
  throw new Error("Start the live check with `npm run test:live`.");
}

export default defineConfig({
  testDir: "checks",
  outputDir: "test-results",
  // One account and one site, which throttles: never in parallel, and no retries to hide a finding.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 120_000,
  // No HTML or JSON report and no trace: they name each `fill` after the text it typed, and
  // signing in types a password.
  reporter: "list",
  use: {
    ...devices["Desktop Chrome"],
    trace: "off",
    // SharePoint's content policy blocks an injected script.
    bypassCSP: true,
    // Requests a service worker handles can be neither counted nor blocked.
    serviceWorkers: "block",
  },
});
