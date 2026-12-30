import { useContext, useEffect, useMemo, useState } from "react";
import {
  sourceKey,
  type EntityCtor,
  type IEntity,
  type IListHandle,
} from "@speel/core";
import type {
  PermissionKind,
  ResourceRef,
  SiteUser,
  SpeelIdentity,
} from "@speel/identity";
import { IdentityContext } from "../context.js";

/** The identity the host wired, or `undefined` — the hooks below stay inert without one. */
export function useIdentity(): SpeelIdentity | undefined {
  return useContext(IdentityContext);
}

/** The signed-in user, once resolved. `undefined` until then, and without an identity. */
export function useCurrentUser(): {
  user: SiteUser | undefined;
  ready: boolean;
} {
  const identity = useIdentity();
  const [user, setUser] = useState<SiteUser | undefined>(undefined);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!identity) return;
    let live = true;
    void identity.users.me().then(
      (resolved) => {
        if (live) {
          setUser(resolved);
          setReady(true);
        }
      },
      () => {
        if (live) setReady(true);
      }, // an unresolvable user is "no user", not a crash
    );
    return () => {
      live = false;
    };
  }, [identity]);

  return { user, ready };
}

/**
 * Deny while deciding.
 *
 * Authorization is asynchronous and rendering is not, so there is a moment before the answer
 * exists. Returning `true` early would render a button that then vanishes — briefly offering
 * an action the user cannot take — so these resolve to `false` first and `ready` tells a
 * caller that wants a skeleton instead.
 *
 * The stored answer remembers which question it belongs to. Resetting it in the effect would
 * be a render too late: the first render for another row would still show the previous row's.
 */
function useAsyncDecision(
  decide: (() => Promise<boolean>) | undefined,
  deps: readonly unknown[],
) {
  // A new token whenever the deps change, so returning to an earlier question is a new one.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const question = useMemo(() => ({}), deps);
  const [answer, setAnswer] = useState<{
    question: object;
    allowed: boolean;
  }>();

  useEffect(() => {
    if (!decide) return;
    let live = true;
    const settle = (allowed: boolean) => {
      if (live) setAnswer({ question, allowed });
    };
    void decide().then(settle, () => settle(false)); // an error is a denial
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [question]);

  const current = answer?.question === question ? answer : undefined;
  return { allowed: current?.allowed ?? false, ready: current !== undefined };
}

/**
 * Dependencies that stay equal across renders for the same resource.
 *
 * `row(Contract, 7)` builds a fresh object every render, which is exactly how a caller would
 * naturally write it — and a raw object in a dependency array would re-run the effect forever.
 * Descriptors compare by value and an entity type by its own reference. An entity compares by
 * reference and Id: a save gives a new one its Id in place, and that is a new question.
 */
function resourceDeps(
  on: [] | [resource: ResourceRef | undefined],
): readonly [unknown, unknown, unknown] {
  // A caller the types do not reach may hand over null for a row still loading.
  const resource = on[0] ?? undefined;
  // The prototype check is what keeps an entity with a `kind` column from passing for a
  // descriptor. Identity's `isDescriptor` (ResourceResolver) draws the same line; keep the two
  // in step.
  if (
    resource !== undefined &&
    Object.getPrototypeOf(resource) === Object.prototype
  ) {
    const { kind, source, id } = resource as {
      kind?: unknown;
      source?: IListHandle | EntityCtor;
      id?: number;
    };
    if (kind === "root" || kind === "source" || kind === "row") {
      return [
        kind,
        typeof source === "object" ? sourceKey(source) : source,
        id,
      ];
    }
  }
  // Naming no resource asks about the root; naming one that is still undefined asks nothing.
  const id =
    typeof resource === "object" ? (resource as IEntity).Id : undefined;
  return [resource, on.length, id];
}

/**
 * A named policy, evaluated against the current user — at its own scope, or at a resource.
 *
 * A resource passed as `undefined` is one still loading, and is not ready.
 */
export function useAuthorized(
  policy: string,
  ...on: [] | [resource: ResourceRef | undefined]
): { allowed: boolean; ready: boolean } {
  const identity = useIdentity();
  const resource = on[0] ?? undefined;
  let decide: (() => Promise<boolean>) | undefined;
  if (identity && on.length === 0) {
    decide = () => identity.authorization.authorize(policy);
  } else if (identity && resource !== undefined) {
    decide = () => identity.authorization.authorize(policy, resource);
  }
  return useAsyncDecision(decide, [identity, policy, ...resourceDeps(on)]);
}

/**
 * One permission at a resource — the root unless another is given.
 *
 * A resource passed as `undefined` is one still loading, and is not ready.
 */
export function usePermission(
  kind: PermissionKind,
  ...on: [] | [resource: ResourceRef | undefined]
): { allowed: boolean; ready: boolean } {
  const identity = useIdentity();
  const resource = on[0] ?? undefined;
  let decide: (() => Promise<boolean>) | undefined;
  if (identity && on.length === 0) {
    decide = () => identity.authorization.hasPermission(kind);
  } else if (identity && resource !== undefined) {
    decide = () => identity.authorization.hasPermission(kind, resource);
  }
  return useAsyncDecision(decide, [identity, kind, ...resourceDeps(on)]);
}
