import type { Page } from "@playwright/test";
import { withoutCallLog } from "./callLog.ts";

/** What happens to one send of a `$batch`. */
export type Fate =
  | "pass"
  /** It never leaves the browser, which sees a network error. */
  | "block"
  /** SharePoint gets it and acts on it, and the browser sees a network error. */
  | "lose the answer"
  /** SharePoint is too busy to take it, and says how long to wait. */
  | { retryAfter: number }
  /** SharePoint gets it. Its answer is held back until this is done. */
  | { beforeAnswer: () => Promise<unknown> };

/** One `$batch` of writes, however many times PnPjs sent it. */
export interface SentBatch {
  /** The writes in it, in order, as `METHOD path`, with the path relative to `_api/`. */
  readonly operations: readonly string[];
  sends: number;
}

const OPERATION = /^(POST|PATCH|PUT|MERGE|DELETE) (\S.*) HTTP\/1\.1\s*$/gm;

function operationsIn(body: string): string[] {
  return [...body.matchAll(OPERATION)].map(([, method, url]) => {
    const path = decodeURIComponent(url!).split(/\/_api\//i)[1] ?? url!;
    return `${method} ${path}`;
  });
}

/**
 * Decides the fate of every `$batch` that writes, and records them. PnPjs sends the same request
 * again when its answer is lost or SharePoint is busy, so a send with a body already seen counts
 * as another send of that batch. Batches of reads pass untouched.
 *
 * `decide` gets the batch's position and which send this is, both from 1.
 */
export async function interceptBatches(
  page: Page,
  decide: (batch: number, send: number) => Fate,
): Promise<readonly SentBatch[]> {
  const batches: (SentBatch & { body: string })[] = [];
  await page.route(/\/\$batch$/i, async (route) => {
    const body = route.request().postData() ?? "";
    const operations = operationsIn(body);
    if (operations.length === 0) return route.continue();

    let batch = batches.find((sent) => sent.body === body);
    if (batch === undefined) {
      batch = { operations, sends: 0, body };
      batches.push(batch);
    }
    batch.sends++;
    const fate = decide(batches.indexOf(batch) + 1, batch.sends);

    if (fate === "pass") return route.continue();
    if (fate === "block") return route.abort("internetdisconnected");
    if (typeof fate === "object" && "retryAfter" in fate) {
      return route.fulfill({
        status: 429,
        headers: { "Retry-After": String(fate.retryAfter) },
      });
    }
    const response = await withoutCallLog("$batch", () =>
      route.fetch({ timeout: 90_000 }),
    );
    if (!response.ok()) {
      throw new Error(`SharePoint answered ${response.status()} to a $batch.`);
    }
    if (fate === "lose the answer") return route.abort("connectionreset");
    await fate.beforeAnswer();
    return route.fulfill({ response });
  });
  return batches;
}
