import { describe, it, expect } from "vitest";
import * as React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import { DbContext, ModelBuilder } from "@speel/core";
import {
  initSpeelIdentity,
  root,
  row,
  type PermissionKind,
  type ResolvedResource,
  type ResourceRef,
} from "@speel/identity";
import { FakeIdentityProvider } from "@speel/identity/testing";
import { SpeelProvider } from "../src/SpeelProvider.js";
import {
  useAuthorized,
  useCurrentUser,
  useIdentity,
  usePermission,
} from "../src/identity/useIdentity.js";
import { usePeopleSearch } from "../src/context.js";
import { fakeAdapter } from "./fakeAdapter.js";
import { makeFakeProvider } from "./fakeProvider.js";

const list = (title: string): ResolvedResource => ({
  kind: "source",
  source: { kind: "title", value: title },
});

class Thing {
  Id?: number;
  Title?: string;
}
class Other {
  Id?: number;
  Title?: string;
}
/** An entity with a column of its own named `kind`, holding a descriptor's word. */
class Site {
  Id?: number;
  kind = "root";
}
class TCtx extends DbContext {
  protected override onModelCreating(mb: ModelBuilder): void {
    mb.entity(Thing, (b) => {
      b.toList("Things");
      b.property((e) => e.Title).isText();
    });
    mb.entity(Other, (b) => {
      b.toList("Others");
      b.property((e) => e.Title).isText();
    });
    mb.entity(Site, (b) => {
      b.toList("Sites");
      b.property((e) => e.kind).isText();
    });
  }
}

function setup(configure: (p: FakeIdentityProvider) => void = () => undefined) {
  const ctx = new TCtx({ provider: makeFakeProvider({ Things: [] }) } as never);
  const ids = new FakeIdentityProvider();
  configure(ids);
  const identity = initSpeelIdentity(ctx as never, (b) =>
    b
      .useProvider(ids)
      .addPolicy("Publish", (p) =>
        p.requirePermission("create").on(list("Views")),
      ),
  );
  return { ctx, ids, identity };
}

const wrap = (identity: unknown, ctx: unknown, ui: React.ReactElement) =>
  render(
    <SpeelProvider
      db={ctx as never}
      ui={fakeAdapter}
      identity={identity as never}
    >
      {ui}
    </SpeelProvider>,
  );

function Authorized(): JSX.Element {
  const { allowed, ready } = useAuthorized("Publish");
  return <div>{`allowed:${String(allowed)} ready:${String(ready)}`}</div>;
}

describe("identity hooks", () => {
  it("exposes the identity the host wired", () => {
    const { ctx, identity } = setup();
    function Probe(): JSX.Element {
      return <div>{useIdentity() ? "wired" : "inert"}</div>;
    }
    wrap(identity, ctx, <Probe />);
    expect(screen.getByText("wired")).toBeTruthy();
  });

  it("stays inert with no identity, rather than throwing", async () => {
    const ctx = new TCtx({
      provider: makeFakeProvider({ Things: [] }),
    } as never);
    render(
      <SpeelProvider db={ctx as never} ui={fakeAdapter}>
        <Authorized />
      </SpeelProvider>,
    );
    // Never ready, never allowed — a component need not know how the app is wired.
    expect(screen.getByText("allowed:false ready:false")).toBeTruthy();
  });

  it("denies while deciding, then allows", async () => {
    const { ctx, identity, ids } = setup((p) =>
      p.seedPermissions(list("Views"), ["create"]),
    );
    void ids;
    wrap(identity, ctx, <Authorized />);
    // The rule that matters: false first, never true-then-false. A button that appears late is
    // better than one that is offered and then withdrawn.
    expect(screen.getByText("allowed:false ready:false")).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByText("allowed:true ready:true")).toBeTruthy(),
    );
  });

  it("settles on denied when the policy fails", async () => {
    const { ctx, identity } = setup((p) =>
      p.seedPermissions(list("Views"), ["read"]),
    );
    wrap(identity, ctx, <Authorized />);
    await waitFor(() =>
      expect(screen.getByText("allowed:false ready:true")).toBeTruthy(),
    );
  });

  it("treats an authorization error as a denial, not a crash", async () => {
    const { ctx, identity, ids } = setup();
    ids.getEffectivePermissionsAsync = () =>
      Promise.reject(new Error("offline"));
    wrap(identity, ctx, <Authorized />);
    await waitFor(() =>
      expect(screen.getByText("allowed:false ready:true")).toBeTruthy(),
    );
  });

  it("answers a bare permission at a resource built inline", async () => {
    const { ctx, identity } = setup((p) =>
      p.seedPermissions(list("Contracts"), ["delete"]),
    );
    function Probe(): JSX.Element {
      // Deliberately inline: `list(...)` returns a fresh object per render, and a raw object in
      // the effect's dependencies re-fetches forever. This test hangs if that regresses.
      const { allowed } = usePermission("delete", list("Contracts"));
      return <div>{`can:${String(allowed)}`}</div>;
    }
    wrap(identity, ctx, <Probe />);
    await waitFor(() => expect(screen.getByText("can:true")).toBeTruthy());
  });

  it("resolves the current user", async () => {
    const { ctx, identity, ids } = setup();
    ids.setCurrentUser({ Id: 7, Title: "Ada", LoginName: "ada" });
    function Probe(): JSX.Element {
      const { user, ready } = useCurrentUser();
      return <div>{ready ? `user:${user?.Title ?? "none"}` : "loading"}</div>;
    }
    wrap(identity, ctx, <Probe />);
    expect(screen.getByText("loading")).toBeTruthy();
    await waitFor(() => expect(screen.getByText("user:Ada")).toBeTruthy());
  });

  it("supplies people search from identity, and the prop still wins", async () => {
    const { ctx, identity, ids } = setup();
    ids.seedUser({ Id: 8, Title: "Grace Hopper", LoginName: "grace" });

    let seen: string[] = [];
    function Probe(): JSX.Element {
      const search = usePeopleSearch();
      React.useEffect(() => {
        void search?.("hopp").then((hits) => {
          seen = hits.map((p) => p.Title ?? "");
        });
      }, [search]);
      return <div>probe</div>;
    }

    wrap(identity, ctx, <Probe />);
    await waitFor(() => expect(seen).toEqual(["Grace Hopper"]));

    seen = [];
    render(
      <SpeelProvider
        db={ctx as never}
        ui={fakeAdapter}
        identity={identity as never}
        peopleSearch={() =>
          Promise.resolve([{ Title: "From the prop" } as never])
        }
      >
        <Probe />
      </SpeelProvider>,
    );
    await waitFor(() => expect(seen).toEqual(["From the prop"]));
  });
});

const rowOf = (title: string, id: number): ResolvedResource => ({
  kind: "row",
  source: { kind: "title", value: title },
  id,
});

const thing = Object.assign(new Thing(), { Id: 1 });

/** A hook under a wired identity, keeping what every render saw rather than only the last. */
function probe(
  identity: unknown,
  ctx: unknown,
  useDecision: (resource: ResourceRef | undefined) => {
    allowed: boolean;
    ready: boolean;
  },
  initial: ResourceRef | undefined,
) {
  const renders: string[] = [];
  function Probe({ on }: { on: ResourceRef | undefined }): JSX.Element {
    const { allowed, ready } = useDecision(on);
    const seen = `allowed:${String(allowed)} ready:${String(ready)}`;
    renders.push(seen);
    return <div>{seen}</div>;
  }
  const tree = (on: ResourceRef | undefined) => (
    <SpeelProvider
      db={ctx as never}
      ui={fakeAdapter}
      identity={identity as never}
    >
      <Probe on={on} />
    </SpeelProvider>
  );
  const view = render(tree(initial));
  return {
    renders,
    /** Re-renders with another resource and returns what the first render of it showed. */
    change(on: ResourceRef | undefined): string {
      const from = renders.length;
      view.rerender(tree(on));
      return renders[from]!;
    },
    settles: (seen: string) =>
      waitFor(() => expect(screen.getByText(seen)).toBeTruthy()),
  };
}

const useUpdate = (on: ResourceRef | undefined) => usePermission("update", on);

/** Long enough for a question, had one been asked, to reach the provider and come back. */
const flush = () => act(() => new Promise<void>((r) => setTimeout(r, 0)));

describe("a resource that is still loading", () => {
  const unknown = "allowed:false ready:false";
  const granted = "allowed:true ready:true";
  const denied = "allowed:false ready:true";

  it("is not answered for the root, and asks nothing", async () => {
    const { ctx, identity, ids } = setup((p) =>
      p.seedPermissions(root(), ["update"]),
    );
    const view = probe(identity, ctx, useUpdate, undefined);
    await flush();
    expect(new Set(view.renders)).toEqual(new Set([unknown]));
    expect(ids.reads).toEqual([]);
  });

  it("holds a policy back too", async () => {
    const { ctx, identity, ids } = setup((p) =>
      p.seedPermissions(list("Views"), ["create"]),
    );
    const view = probe(
      identity,
      ctx,
      (on) => useAuthorized("Publish", on),
      undefined,
    );
    await flush();
    expect(new Set(view.renders)).toEqual(new Set([unknown]));
    expect(ids.reads).toEqual([]);
  });

  it("is answered once the row arrives", async () => {
    const { ctx, identity } = setup((p) =>
      p.seedPermissions(rowOf("Things", 1), ["update"]),
    );
    const view = probe(identity, ctx, useUpdate, undefined);
    expect(view.change(thing)).toBe(unknown);
    await view.settles(granted);
  });

  it("drops the answer on the very render the row goes away", async () => {
    const { ctx, identity } = setup((p) =>
      p.seedPermissions(rowOf("Things", 1), ["update"]),
    );
    const view = probe(identity, ctx, useUpdate, thing);
    await view.settles(granted);
    expect(view.change(undefined)).toBe(unknown);
    // Nor is the old answer brought back before the row has been asked about again.
    expect(view.change(thing)).toBe(unknown);
    await view.settles(granted);
  });

  it("never shows one row's answer for another", async () => {
    const { ctx, identity } = setup((p) => {
      p.seedPermissions(rowOf("Things", 1), ["update"]);
      p.seedPermissions(rowOf("Things", 2), ["read"]);
    });
    const view = probe(identity, ctx, useUpdate, row(Thing, 1));
    await view.settles(granted);
    expect(view.change(row(Thing, 2))).toBe(unknown);
    await view.settles(denied);
  });

  it("asks once for a descriptor rebuilt on every render", async () => {
    const { ctx, identity, ids } = setup((p) =>
      p.seedPermissions(rowOf("Things", 1), ["update"]),
    );
    const view = probe(identity, ctx, useUpdate, row(Thing, 1));
    await view.settles(granted);
    expect(view.change(row(Thing, 1))).toBe(granted);
    await flush();
    expect(ids.reads).toHaveLength(1);
  });

  it("asks again when only the row's type changes", async () => {
    const { ctx, identity, ids } = setup((p) => {
      p.seedPermissions(rowOf("Things", 1), ["update"]);
      p.seedPermissions(rowOf("Others", 1), ["read"]);
    });
    const view = probe(identity, ctx, useUpdate, row(Thing, 1));
    await view.settles(granted);
    expect(view.change(row(Other, 1))).toBe(unknown);
    await view.settles(denied);
    expect(ids.reads).toHaveLength(2);
  });

  it("does not mistake an entity's own `kind` for a descriptor's", async () => {
    const { ctx, identity } = setup((p) => {
      p.seedPermissions(rowOf("Sites", 1), ["update"]);
      p.seedPermissions(rowOf("Sites", 2), ["read"]);
    });
    const site = (id: number) => Object.assign(new Site(), { Id: id });
    const view = probe(identity, ctx, useUpdate, site(1));
    await view.settles(granted);
    expect(view.change(site(2))).toBe(unknown);
    await view.settles(denied);
  });

  it("asks again when a new entity gets its id", async () => {
    const { ctx, identity } = setup((p) =>
      p.seedPermissions(rowOf("Things", 1), ["update"]),
    );
    const unsaved = new Thing();
    const view = probe(identity, ctx, useUpdate, unsaved);
    await view.settles(denied);
    // What a save does: the same object, now naming a row.
    unsaved.Id = 1;
    expect(view.change(unsaved)).toBe(unknown);
    await view.settles(granted);
  });

  it("treats null like undefined, for a caller the types do not reach", async () => {
    const { ctx, identity, ids } = setup((p) =>
      p.seedPermissions(root(), ["update"]),
    );
    function useBoth(on: ResourceRef | undefined) {
      const permission = usePermission("update", on);
      const policy = useAuthorized("Publish", on);
      return {
        allowed: permission.allowed || policy.allowed,
        ready: permission.ready || policy.ready,
      };
    }
    const view = probe(identity, ctx, useBoth, null as never);
    await flush();
    expect(new Set(view.renders)).toEqual(new Set([unknown]));
    expect(ids.reads).toEqual([]);
  });

  it("ignores an earlier question's answer that arrives late", async () => {
    const { ctx, identity, ids } = setup();
    const pending: ((granted: ReadonlySet<PermissionKind>) => void)[] = [];
    ids.getEffectivePermissionsAsync = () =>
      new Promise((resolve) => pending.push(resolve));
    const view = probe(identity, ctx, useUpdate, row(Thing, 1));
    await flush();
    view.change(row(Thing, 2));
    await flush();
    expect(pending).toHaveLength(2);

    await act(async () => pending[1]!(new Set<PermissionKind>(["update"])));
    await view.settles(granted);
    await act(async () => pending[0]!(new Set()));
    await flush();
    expect(view.renders.at(-1)).toBe(granted);
  });

  it("answers for the root when no resource is named", async () => {
    const { ctx, identity } = setup((p) => p.seedPermissions(root(), ["read"]));
    probe(identity, ctx, () => usePermission("read"), undefined);
    await waitFor(() => expect(screen.getByText(granted)).toBeTruthy());
  });
});
