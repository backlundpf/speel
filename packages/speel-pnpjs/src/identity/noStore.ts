import type { Queryable } from "@pnp/queryable";

/** A request that neither reads nor writes the browser's HTTP cache. */
export function NoStore() {
  return (instance: Queryable): Queryable => {
    instance.on.pre(async function (url, init, result) {
      init.cache = "no-store";
      return [url, init, result];
    });
    return instance;
  };
}
