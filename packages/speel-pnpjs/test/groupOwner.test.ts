import { describe, it, expect } from "vitest";
import { spfi, DefaultHeaders, DefaultInit } from "@pnp/sp";
import { DefaultParse, type Queryable } from "@pnp/queryable";
import { SharePointIdentityProvider } from "../src/identity/SharePointIdentityProvider.js";

// Real PnP, and a transport that does what SharePoint does (seen live): REST's SetUserAsOwner
// answers 200 to a group's id and changes nothing, while the client object model, which its
// ProcessQuery endpoint speaks, takes a group.
const WEB = "https://contoso.sharepoint.com/sites/p";
const OWNERS = 3;
const ADA = 7;
const NEW_GROUP = 40;
const CREATOR = 1;

function sharePoint(
  options: { csomError?: string; ignoresOwner?: boolean } = {},
) {
  const state = { owner: CREATOR };
  const seen: {
    method: string;
    path: string;
    cache: RequestCache | undefined;
    type: string | null;
    body: string;
  }[] = [];
  const json = (body: unknown) =>
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  const change = (id: number) => {
    if (!options.ignoresOwner) state.owner = id;
  };

  const behavior = (instance: Queryable) => {
    instance.on.send.replace(async function (url: URL, init: RequestInit) {
      const path = decodeURIComponent(url.toString()).slice(WEB.length + 1);
      const body = typeof init.body === "string" ? init.body : "";
      seen.push({
        method: init.method ?? "GET",
        path,
        cache: init.cache,
        type: new Headers(init.headers).get("Content-Type"),
        body,
      });
      const setUser = /SetUserAsOwner\((\d+)\)/i.exec(path);
      if (setUser) {
        const id = Number(setUser[1]);
        if (id !== OWNERS) change(id);
        return json({});
      }
      if (path === "_vti_bin/client.svc/ProcessQuery") {
        if (options.csomError !== undefined) {
          return json([
            {
              ErrorInfo: {
                ErrorMessage: options.csomError,
                ErrorCode: -2147024891,
                ErrorTypeName: "System.UnauthorizedAccessException",
              },
            },
          ]);
        }
        const ids = [...body.matchAll(/Type="Number">(\d+)</g)].map((m) =>
          Number(m[1]),
        );
        expect(ids).toEqual([NEW_GROUP, OWNERS]);
        change(ids[1]!);
        return json([{ ErrorInfo: null }]);
      }
      if (/sitegroups\?/i.test(path)) {
        const id = Number(/Id eq (\d+)/i.exec(path.replace(/\+/g, " "))![1]);
        return json({ value: id === OWNERS ? [{ Id: OWNERS }] : [] });
      }
      if (/sitegroups\(40\)\/owner/i.test(path)) {
        return json({ Id: state.owner });
      }
      throw new Error(`Unexpected request: ${path}`);
    });
    return instance;
  };
  const sp = spfi(WEB).using(
    DefaultInit(),
    DefaultHeaders(),
    DefaultParse(),
    behavior,
  );
  return { provider: new SharePointIdentityProvider(sp), state, seen };
}

describe("SharePointIdentityProvider.setGroupOwnerAsync", () => {
  it("makes a group the owner, which REST would silently not do", async () => {
    const { provider, state, seen } = sharePoint();
    await provider.setGroupOwnerAsync(NEW_GROUP, OWNERS);
    expect(state.owner).toBe(OWNERS);
    expect(seen.some(({ path }) => /SetUserAsOwner/i.test(path))).toBe(false);
    const sent = seen.find(({ path }) => path.includes("ProcessQuery"))!;
    expect(sent.method).toBe("POST");
    expect(sent.type).toBe("text/xml");
  });

  it("makes a user the owner over REST", async () => {
    const { provider, state, seen } = sharePoint();
    await provider.setGroupOwnerAsync(NEW_GROUP, ADA);
    expect(state.owner).toBe(ADA);
    expect(seen.some(({ path }) => path.includes("ProcessQuery"))).toBe(false);
  });

  it("rejects with SharePoint's message, which arrives in a 200", async () => {
    const { provider, state } = sharePoint({ csomError: "Access denied." });
    await expect(
      provider.setGroupOwnerAsync(NEW_GROUP, OWNERS),
    ).rejects.toThrow("Access denied.");
    expect(state.owner).toBe(CREATOR);
  });

  it.each([
    ["a group", OWNERS],
    ["a user", ADA],
  ])(
    "rejects when SharePoint accepts %s and changes nothing",
    async (_, ownerId) => {
      const { provider } = sharePoint({ ignoresOwner: true });
      await expect(
        provider.setGroupOwnerAsync(NEW_GROUP, ownerId),
      ).rejects.toThrow(
        `SharePoint accepted principal ${ownerId} as the owner of group 40, but principal 1 still owns it.`,
      );
    },
  );

  it("reads the owner back past the browser's cache", async () => {
    const { provider, seen } = sharePoint();
    await provider.setGroupOwnerAsync(NEW_GROUP, OWNERS);
    expect(seen.at(-1)).toMatchObject({ method: "GET", cache: "no-store" });
    expect(seen.at(-1)!.path).toMatch(/\/owner/i);
  });
});
