import { forbiddenWrite } from "./guard.ts";

/**
 * Makes `target.fetch` refuse what `forbiddenWrite` forbids, for good. SharePoint's own scripts
 * replace `fetch` seconds after a page opens, so wrapping it once does not last. This takes over
 * the property instead: whatever is put there later is what sends, and is guarded as well.
 */
export function guardFetch(target: { fetch: typeof fetch }): void {
  const guarded =
    (send: typeof fetch): typeof fetch =>
    async (input, init) => {
      const request = input instanceof Request ? input : undefined;
      const url = request?.url ?? String(input);
      const method = init?.method ?? request?.method;
      const body = typeof init?.body === "string" ? init.body : undefined;
      const reason = forbiddenWrite(url, method, body);
      if (reason !== null) throw new Error(reason);
      return send(input, init);
    };
  // Each wraps the sender of its moment, so that a page wrapping what it found cannot loop.
  let current = guarded(target.fetch.bind(target));
  Object.defineProperty(target, "fetch", {
    get: () => current,
    set: (next: typeof fetch) => {
      current = guarded(next);
    },
  });
}
