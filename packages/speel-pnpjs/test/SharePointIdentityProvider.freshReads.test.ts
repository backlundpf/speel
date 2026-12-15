import { describe, it, expect } from "vitest";
import { spfi, DefaultInit, DefaultHeaders } from "@pnp/sp";
import { DefaultParse, type Queryable } from "@pnp/queryable";
import { SharePointIdentityProvider } from "../src/identity/SharePointIdentityProvider.js";

// Real PnP, fake transport. PnP's DefaultInit sends GETs with `cache: "no-cache"`, so the
// browser revalidates a cached copy by ETag; an item's or list's ETag tracks its content
// version, which a permission change does not bump. SharePoint then answers 304 and the
// browser serves the permissions as they were before the change — a re-read after breaking
// inheritance still said "inherits" (found live). Permission reads must not touch the cache.
const WEB = "https://contoso.sharepoint.com/sites/p";

function capture(body: unknown) {
  const seen: { url: string; cache: RequestCache | undefined }[] = [];
  const behavior = (instance: Queryable) => {
    instance.on.send.replace(async function (url: URL, init: RequestInit) {
      seen.push({ url: url.toString(), cache: init.cache });
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    return instance;
  };
  return {
    sp: spfi(WEB).using(
      DefaultInit(),
      DefaultHeaders(),
      DefaultParse(),
      behavior,
    ),
    seen,
  };
}

const ITEM = { kind: "item", list: "Tasks", id: 39 } as const;

describe("SharePointIdentityProvider permission reads bypass the HTTP cache", () => {
  it("reads a securable snapshot with cache: no-store", async () => {
    const { sp, seen } = capture({
      HasUniqueRoleAssignments: true,
      RoleAssignments: [],
    });
    await new SharePointIdentityProvider(sp).getSecurableAsync(ITEM);
    expect(seen).toHaveLength(1);
    expect(seen[0]!.cache).toBe("no-store");
  });

  it("reads role assignments with cache: no-store", async () => {
    const { sp, seen } = capture([]);
    await new SharePointIdentityProvider(sp).getRoleAssignmentsAsync(ITEM);
    expect(seen.map((s) => s.cache)).toEqual(["no-store"]);
  });

  it("reads another user's effective permissions with cache: no-store", async () => {
    const { sp, seen } = capture({ High: "0", Low: "0" });
    await new SharePointIdentityProvider(sp).getEffectivePermissionsAsync(
      ITEM,
      "i:0#.f|membership|someone@contoso.com",
    );
    expect(seen.map((s) => s.cache)).toEqual(["no-store"]);
  });
});
