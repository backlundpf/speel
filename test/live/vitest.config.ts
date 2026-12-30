import { defineConfig } from "vitest/config";

// The helpers' unit tests only. The checks are Playwright's, and end in .spec.ts.
export default defineConfig({
  root: import.meta.dirname,
  test: { environment: "node", include: ["**/*.test.ts"] },
});
