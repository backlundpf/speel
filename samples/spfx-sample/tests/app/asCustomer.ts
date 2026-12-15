// A storage provider as one customer's account sees SharePoint, for the offline portal
// fixture: the internal-only lists refuse every request (as SharePoint answers a list the user
// has no access to), the customer-visible lists return only rows under the customer's own
// folder, and Customers returns only the customer's own row. Everything else (Tags, Site
// Pages, identity's lists, people) reads as it is. No change-token reads: the portal does not
// cache.
import type {
  IReadOperation,
  IReadOperationResult,
  ISourceHandle,
  IStorageProvider,
} from "@speel/core";
import { CUSTOMER_VISIBLE_LISTS } from "../../src/app/access/accessModel";

export interface AsCustomerOptions {
  /** The customer's folder in each customer-visible list (`customer-1`). */
  folder: string;
  /** List titles the customer cannot read at all. */
  refused: readonly string[];
  /** Every refused attempt's list title is pushed here, in order. */
  log: string[];
  /** The site the lists live in, as the fake stores folders (`/sites/dev`). */
  site?: string;
}

type Row = Record<string, unknown>;

/** What SharePoint answers a user with no access to a list: it does not exist. */
function noAccess(listTitle: string): Error {
  return Object.assign(
    new Error(
      `List '${listTitle}' does not exist at site with URL 'https://contoso.sharepoint.com/sites/dev'.`,
    ),
    { status: 404 },
  );
}

const titleOf = (source: unknown): string | null => {
  const s = source as { kind?: string; value?: unknown } | null | undefined;
  return s?.kind === "title" && typeof s.value === "string" ? s.value : null;
};

/**
 * `provider`, read as the customer whose folder is `opts.folder`. A proxy: the wrapped
 * provider's own switches (a test's `failDeletes`) and seeding still act on it.
 */
export function asCustomer<P extends IStorageProvider>(
  provider: P,
  opts: AsCustomerOptions,
): P {
  const site = opts.site ?? "/sites/dev";
  const customerId = Number(/(\d+)$/.exec(opts.folder)?.[1] ?? NaN);
  const p = provider as unknown as IStorageProvider;

  const guard = (source: unknown): void => {
    const t = titleOf(source);
    if (t !== null && opts.refused.includes(t)) {
      opts.log.push(t);
      throw noAccess(t);
    }
  };

  /** The rows of `items` the customer can see. */
  const visible = async (
    source: ISourceHandle,
    items: Row[],
  ): Promise<Row[]> => {
    const t = titleOf(source);
    if (t === "Customers")
      return items.filter((r) => Number(r["ID"] ?? r["Id"]) === customerId);
    if (t === null || !CUSTOMER_VISIBLE_LISTS.includes(t)) return items;
    const ids = items.map((r) => Number(r["ID"] ?? r["Id"]));
    if (ids.length === 0) return items;
    // Where each row is stored: the fake keeps it as `__folder` (or a file's FileDirRef).
    const stored = await p.getItemsByIdsAsync(source, ids, [
      "__folder",
      "FileDirRef",
    ]);
    const base = `${site}/${t}/${opts.folder}`;
    const inside = new Set(
      stored
        .filter((r): r is Row => r !== null)
        .filter((r) => {
          const dir = String(r["__folder"] ?? r["FileDirRef"] ?? "");
          return dir === base || dir.startsWith(`${base}/`);
        })
        .map((r) => Number(r["ID"])),
    );
    return items.filter((r) => inside.has(Number(r["ID"] ?? r["Id"])));
  };

  const wrapped: Partial<IStorageProvider> = {
    async getItemByIdAsync(source, id, fields, o) {
      guard(source);
      const row = await p.getItemByIdAsync(source, id, fields, o);
      return row ? ((await visible(source, [row]))[0] ?? null) : null;
    },
    async getItemsByIdsAsync(source, ids, fields, o) {
      guard(source);
      const rows = await p.getItemsByIdsAsync(source, ids, fields, o);
      const seen = new Set(
        await visible(
          source,
          rows.filter((r): r is Row => r !== null),
        ),
      );
      return rows.map((r) => (r && seen.has(r) ? r : null));
    },
    async getItemsPagedAsync(source, fields, pageSize, cursor, o) {
      guard(source);
      const page = await p.getItemsPagedAsync(
        source,
        fields,
        pageSize,
        cursor,
        o,
      );
      return { ...page, items: await visible(source, page.items) };
    },
    async countAsync(source, o) {
      guard(source);
      let n = 0;
      let cursor: string | undefined;
      for (;;) {
        const page = await wrapped.getItemsPagedAsync!(
          source,
          ["ID"],
          5000,
          cursor,
          o,
        );
        n += page.items.length;
        if (!page.nextCursor) return n;
        cursor = page.nextCursor;
      }
    },
    async executeReadBatchAsync(
      operations: readonly IReadOperation[],
    ): Promise<readonly IReadOperationResult[]> {
      const out: IReadOperationResult[] = [];
      for (const op of operations) {
        if (op.kind === "itemsByIds") {
          const rows = await wrapped.getItemsByIdsAsync!(
            op.source,
            op.ids,
            op.fields,
            {
              ...(op.expand ? { expand: op.expand } : {}),
              ...(op.properties ? { properties: op.properties } : {}),
            },
          );
          out.push({
            clientToken: op.clientToken,
            items: rows.filter((r): r is Row => r !== null),
          });
          continue;
        }
        const items: Row[] = [];
        let cursor: string | undefined;
        for (;;) {
          const page = await wrapped.getItemsPagedAsync!(
            op.source,
            op.fields,
            op.pageSize,
            cursor,
            op.options,
          );
          items.push(...page.items);
          if (!page.nextCursor) break;
          cursor = page.nextCursor;
        }
        out.push({ clientToken: op.clientToken, items });
      }
      return out;
    },
    async executeBatchAsync(operations) {
      for (const op of operations) if ("list" in op) guard(op.list);
      return p.executeBatchAsync(operations);
    },
  };

  return new Proxy(provider, {
    get(target, prop) {
      if (typeof prop === "string" && prop in wrapped)
        return wrapped[prop as keyof IStorageProvider];
      const value = Reflect.get(target, prop, target) as unknown;
      return typeof value === "function"
        ? (value as (...a: unknown[]) => unknown).bind(target)
        : value;
    },
  });
}
