import { test } from "@playwright/test";

/** Reports something a check learned about SharePoint, whether or not it also asserts it. */
export function finding(what: string, data: unknown): void {
  const text = `${what}: ${JSON.stringify(data)}`;
  test.info().annotations.push({ type: "finding", description: text });
  console.log(`  FINDING ${text}`);
}
